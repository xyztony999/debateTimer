import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { appPath } from '../utils/baseUrl';
import GalleryService from '../services/GalleryService';
import ConfigurationService from '../services/ConfigurationService';
import {
    DEFAULT_CONFIGURATION_NAME,
    getStoredConfigurationName,
    setStoredConfigurationName,
} from '../config/configConstants';
import { stageDisplayName } from '../utils/stageDisplayName';
import { pickInitialTemplate } from '../utils/settingsScope';
import { useFeedback } from '../context/FeedbackContext';
import debateStagesData from '../resources/debateTimeSettings.json';
import timerSettingsData from '../resources/debateTimerSettings.json';

/** Generate a short unique ID for custom stages. */
function generateCustomId() {
    return `custom_${Date.now().toString(36)}`;
}

export const EMPTY_LABELS = { 'zh-Hans': '', 'en': '', 'fr-CA': '' };

export function buildConfigSnapshot(debateStages, timerSettings, stageLabels, stageOrder, stageGrace, stageAutoAdvance, teamNames, stagePid, pidOptions) {
    return JSON.stringify({ debateStages, timerSettings, stageLabels, stageOrder, stageGrace, stageAutoAdvance, teamNames, stagePid, pidOptions });
}

export function formatStageTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const rem = seconds % 60;
    return `${minutes}:${rem.toString().padStart(2, '0')}`;
}

/**
 * The whole "Debate templates" tab's form state (S-02 PageSpec): every card,
 * the share/gallery block and the bottom actions read and write this one
 * copy. It lives above the tab so switching to "Timer settings" or "Account
 * & security" keeps unsaved edits in memory (FX-15c) — the dirty snapshot
 * comparison is unchanged from the single-page days.
 */
export function useTemplateEditor({ ownerId, deepLinkName }) {
    const { t, i18n } = useTranslation();
    const { notify, confirm, alert: showAlert } = useFeedback();

    const [debateStages, setDebateStages] = useState({});
    const [timerSettings, setTimerSettings] = useState({});
    const [stageLabels, setStageLabels] = useState({});
    const [stageOrder, setStageOrder] = useState([]);
    const [stageGrace, setStageGrace] = useState({});
    const [stageAutoAdvance, setStageAutoAdvance] = useState({});
    const [teamNames, setTeamNames] = useState({ aff: '', neg: '' });
    const [stagePid, setStagePid] = useState({});
    const [pidOptions, setPidOptions] = useState({ marker: '', lineColor: '' });
    const [pidAnchor, setPidAnchor] = useState(null);
    const [pidStage, setPidStage] = useState(null);

    const [configurationNames, setConfigurationNames] = useState([]);
    const [selectedConfigName, setSelectedConfigName] = useState(DEFAULT_CONFIGURATION_NAME);
    const [newTemplateName, setNewTemplateName] = useState('');
    const savedSnapshotRef = useRef('');

    const [newItemLabels, setNewItemLabels] = useState({ ...EMPTY_LABELS });
    const [newItemTime, setNewItemTime] = useState(60);
    const [newItemMode, setNewItemMode] = useState('single');

    const [draggedItem, setDraggedItem] = useState(null);
    const [dragOverItem, setDragOverItem] = useState(null);
    const [shareEnabled, setShareEnabled] = useState(false);
    const [shareToken, setShareToken] = useState(null);
    const [shareBusy, setShareBusy] = useState(false);
    const [isPublic, setIsPublic] = useState(false);
    const [visibilityBusy, setVisibilityBusy] = useState(false);
    const [creditName, setCreditName] = useState('');
    const loadedCreditRef = useRef('');

    const markClean = useCallback((stages, settings, labels, order, grace = {}, autoAdvance = {}, names = {}, pid = {}, options = {}) => {
        savedSnapshotRef.current = buildConfigSnapshot(stages, settings, labels, order, grace, autoAdvance, names, pid, options);
    }, []);

    const isDirty = useCallback(() => (
        savedSnapshotRef.current !== buildConfigSnapshot(
            debateStages,
            timerSettings,
            stageLabels,
            stageOrder,
            stageGrace,
            stageAutoAdvance,
            teamNames,
            stagePid,
            pidOptions,
        )
    ), [debateStages, timerSettings, stageLabels, stageOrder, stageGrace, stageAutoAdvance, teamNames, stagePid, pidOptions]);

    const getOrderedStages = () => {
        if (stageOrder.length > 0) {
            const orderedStages = [];
            stageOrder.forEach((stage) => {
                if (Object.prototype.hasOwnProperty.call(debateStages, stage)) {
                    orderedStages.push(stage);
                }
            });
            Object.keys(debateStages).forEach((stage) => {
                if (!stageOrder.includes(stage)) orderedStages.push(stage);
            });
            return orderedStages;
        }
        return Object.keys(debateStages);
    };

    const applyConfigData = useCallback((data) => {
        const labels = data.stageLabels || {};
        const order = data.stageOrder || Object.keys(data.debateStages);
        const grace = data.stageGrace || {};
        const autoAdvance = data.stageAutoAdvance || {};
        const names = {
            aff: data.teamNames?.aff || '',
            neg: data.teamNames?.neg || '',
        };
        setDebateStages(data.debateStages);
        setTimerSettings(data.timerSettings);
        setStageLabels(labels);
        setStageOrder(order);
        setStageGrace(grace);
        setStageAutoAdvance(autoAdvance);
        const pid = data.stagePid || {};
        const options = { marker: data.pidOptions?.marker || '', lineColor: data.pidOptions?.lineColor || '' };
        setTeamNames(names);
        setStagePid(pid);
        setPidOptions(options);
        markClean(data.debateStages, data.timerSettings, labels, order, grace, autoAdvance, names, pid, options);
    }, [markClean]);

    const applyLocalFallback = useCallback(() => {
        const order = Object.keys(debateStagesData);
        setDebateStages(debateStagesData);
        setTimerSettings(timerSettingsData);
        setStageLabels({});
        setStageOrder(order);
        setStageGrace({});
        setStageAutoAdvance({});
        setTeamNames({ aff: '', neg: '' });
        setStagePid({});
        setPidOptions({ marker: '', lineColor: '' });
        markClean(debateStagesData, timerSettingsData, {}, order, {}, {}, { aff: '', neg: '' }, {}, { marker: '', lineColor: '' });
    }, [markClean]);

    const refreshConfigurationList = useCallback(async () => {
        const listResult = await ConfigurationService.getConfigurations(ownerId);
        if (listResult.success) {
            const names = (listResult.data || []).map((item) => item.name);
            setConfigurationNames(names);
            return names;
        }
        return null;
    }, [ownerId]);

    const loadConfigByName = useCallback(async (name) => {
        const result = await ConfigurationService.loadConfiguration(name, ownerId);
        if (result.success) {
            applyConfigData(result.data);
            setSelectedConfigName(name);
            if (!ownerId) {
                setStoredConfigurationName(name);
            }
            setShareEnabled(Boolean(result.data.shareEnabled));
            setShareToken(result.data.shareToken || null);
            setIsPublic(Boolean(result.data.isPublic));
            setCreditName(result.data.creditName || '');
            loadedCreditRef.current = result.data.creditName || '';
            return true;
        }
        return false;
    }, [applyConfigData, ownerId]);

    useEffect(() => {
        const initializeSettings = async () => {
            try {
                await ConfigurationService.initializeDefaultConfigurations(ownerId);
                const names = await refreshConfigurationList() || [DEFAULT_CONFIGURATION_NAME];
                const target = pickInitialTemplate(
                    names,
                    deepLinkName,
                    getStoredConfigurationName(),
                    DEFAULT_CONFIGURATION_NAME,
                );
                const loaded = await loadConfigByName(target);
                if (!loaded) {
                    applyLocalFallback();
                    setSelectedConfigName(DEFAULT_CONFIGURATION_NAME);
                }
            } catch (error) {
                console.error('Error initializing settings:', error);
                applyLocalFallback();
                setSelectedConfigName(DEFAULT_CONFIGURATION_NAME);
            }
        };
        initializeSettings();
    }, [refreshConfigurationList, loadConfigByName, applyLocalFallback, ownerId, deepLinkName]);

    const handleTemplateSelect = async (event) => {
        const name = event.target.value;
        if (name === selectedConfigName) return;
        if (isDirty()) {
            const accepted = await confirm({
                title: t('settings.confirmTitle'),
                message: t('settings.confirmSwitchTemplate'),
                confirmColor: 'warning',
            });
            if (!accepted) return;
        }
        const loaded = await loadConfigByName(name);
        if (!loaded) {
            notify(t('settings.templateLoadFailed', { name }), { severity: 'error' });
        }
    };

    const createTemplate = async () => {
        const name = newTemplateName.trim();
        if (!name) {
            notify(t('settings.templateNameRequired'), { severity: 'warning' });
            return;
        }
        if (configurationNames.includes(name)) {
            notify(t('settings.templateExists'), { severity: 'warning' });
            return;
        }

        try {
            const result = await ConfigurationService.saveConfiguration(
                name,
                debateStages,
                timerSettings,
                stageOrder,
                stageLabels,
                ownerId,
                stageEnhancements(),
            );
            if (!result.success) {
                notify(t('settings.templateCreateFailed', { message: result.message }), {
                    severity: 'error',
                });
                return;
            }
            setNewTemplateName('');
            await refreshConfigurationList();
            const loaded = await loadConfigByName(name);
            if (!loaded) {
                setSelectedConfigName(name);
                if (!ownerId) {
                    setStoredConfigurationName(name);
                }
                markClean(debateStages, timerSettings, stageLabels, stageOrder, stageGrace, stageAutoAdvance, teamNames, stagePid, pidOptions);
                setShareEnabled(false);
                setShareToken(null);
                setIsPublic(false);
            }
            notify(t('settings.templateCreated', { name }), { severity: 'success' });
        } catch (error) {
            console.error('Error creating template:', error);
            notify(t('settings.templateCreateRetry'), { severity: 'error' });
        }
    };

    const deleteTemplate = async () => {
        if (selectedConfigName === DEFAULT_CONFIGURATION_NAME) {
            notify(t('settings.templateCannotDeleteDefault'), { severity: 'warning' });
            return;
        }
        const accepted = await confirm({
            title: t('settings.confirmTitle'),
            message: t('settings.confirmDeleteTemplate', { name: selectedConfigName }),
            confirmColor: 'error',
            confirmLabel: t('common.delete'),
        });
        if (!accepted) return;

        const deletedName = selectedConfigName;
        try {
            const result = await ConfigurationService.deleteConfiguration(selectedConfigName, ownerId);
            if (!result.success) {
                notify(t('settings.templateDeleteFailed', { message: result.message }), {
                    severity: 'error',
                });
                return;
            }
            const names = await refreshConfigurationList() || [DEFAULT_CONFIGURATION_NAME];
            const next = names.includes(DEFAULT_CONFIGURATION_NAME)
                ? DEFAULT_CONFIGURATION_NAME
                : (names[0] || DEFAULT_CONFIGURATION_NAME);
            const loaded = await loadConfigByName(next);
            if (!loaded) {
                applyLocalFallback();
                setSelectedConfigName(next);
                if (!ownerId) {
                    setStoredConfigurationName(next);
                }
            }
            notify(t('settings.templateDeleted', { name: deletedName, next }), {
                severity: 'success',
            });
        } catch (error) {
            console.error('Error deleting template:', error);
            notify(t('settings.templateDeleteRetry'), { severity: 'error' });
        }
    };

    const handleVisibilityToggle = async (next) => {
        setVisibilityBusy(true);
        const result = await GalleryService.updateVisibility(selectedConfigName, next);
        setVisibilityBusy(false);
        if (!result.success) {
            notify(result.message, { severity: 'error' });
            return;
        }
        setIsPublic(Boolean(result.data.isPublic));
    };

    // Save the credit name on blur/enter while published (empty = anonymous).
    const handleCreditCommit = async () => {
        const next = (creditName || '').trim().slice(0, 20);
        if (next === (loadedCreditRef.current || '')) {
            return;
        }
        setVisibilityBusy(true);
        const result = await GalleryService.updateVisibility(selectedConfigName, true, next);
        setVisibilityBusy(false);
        if (!result.success) {
            notify(result.message, { severity: 'error' });
            return;
        }
        loadedCreditRef.current = next;
        notify(t('settings.creditSaved'), { severity: 'success' });
    };

    const displayShareUrl = shareEnabled && shareToken
        ? `${window.location.origin}${appPath(`/display/${encodeURIComponent(shareToken)}`)}`
        : '';

    const handleShareToggle = async (enabled) => {
        setShareBusy(true);
        const result = await ConfigurationService.updateShare(
            selectedConfigName,
            { enabled },
            ownerId,
        );
        setShareBusy(false);
        if (!result.success) {
            notify(result.message, { severity: 'error' });
            return;
        }
        setShareEnabled(Boolean(result.data?.shareEnabled));
        setShareToken(result.data?.shareToken || null);
    };

    const handleShareRotate = async () => {
        setShareBusy(true);
        const result = await ConfigurationService.updateShare(
            selectedConfigName,
            { enabled: true, rotate: true },
            ownerId,
        );
        setShareBusy(false);
        if (!result.success) {
            notify(result.message, { severity: 'error' });
            return;
        }
        setShareEnabled(Boolean(result.data?.shareEnabled));
        setShareToken(result.data?.shareToken || null);
    };

    const copyShareLink = async () => {
        if (!displayShareUrl) return;
        try {
            await navigator.clipboard.writeText(displayShareUrl);
            notify(t('share.copied'), { severity: 'success' });
        } catch {
            await showAlert({
                title: t('share.copy'),
                message: displayShareUrl,
            });
        }
    };

    const handleDebateStageChange = (key, value) => {
        setDebateStages({ ...debateStages, [key]: value });
    };

    const handleTimerSettingChange = (key, value) => {
        setTimerSettings({ ...timerSettings, [key]: value });
    };

    const handleGraceChange = (key, value) => {
        const clamped = Math.min(300, Math.max(0, parseInt(value, 10) || 0));
        setStageGrace((prev) => ({ ...prev, [key]: clamped }));
    };

    const handleAutoAdvanceChange = (key, checked) => {
        setStageAutoAdvance((prev) => ({ ...prev, [key]: checked }));
    };

    const updateStagePid = (key, patch) => {
        setStagePid((prev) => {
            const entry = { ...(prev[key] || {}), ...patch };
            for (const field of Object.keys(entry)) {
                if (!entry[field]) delete entry[field];
            }
            const next = { ...prev };
            if (Object.keys(entry).length > 0) {
                next[key] = entry;
            } else {
                delete next[key];
            }
            return next;
        });
    };
    const closePidPopover = () => {
        setPidAnchor(null);
        setPidStage(null);
    };

    const stageEnhancements = () => ({ stageGrace, stageAutoAdvance, teamNames, stagePid, pidOptions });

    const saveChanges = async () => {
        try {
            const result = await ConfigurationService.saveConfiguration(
                selectedConfigName,
                debateStages,
                timerSettings,
                stageOrder,
                stageLabels,
                ownerId,
                stageEnhancements(),
            );
            if (result.success) {
                markClean(debateStages, timerSettings, stageLabels, stageOrder, stageGrace, stageAutoAdvance, teamNames, stagePid, pidOptions);
                notify(t('settings.savedSuccess', { name: selectedConfigName }), {
                    severity: 'success',
                });
            } else {
                notify(t('settings.saveFailed', { message: result.message }), {
                    severity: 'error',
                });
            }
        } catch (error) {
            console.error('Error saving configuration:', error);
            notify(t('settings.saveRetry'), { severity: 'error' });
        }
    };

    const loadLocalSettings = async () => {
        const accepted = await confirm({
            title: t('settings.confirmTitle'),
            message: t('settings.confirmReset'),
            confirmColor: 'warning',
        });
        if (!accepted) return;
        setDebateStages(debateStagesData);
        setTimerSettings(timerSettingsData);
        setStageLabels({});
        setStageOrder(Object.keys(debateStagesData));
        setStageGrace({});
        setStageAutoAdvance({});
        setTeamNames({ aff: '', neg: '' });
        setStagePid({});
        setPidOptions({ marker: '', lineColor: '' });
    };

    const addTimerItem = () => {
        const hasAnyLabel = Object.values(newItemLabels).some((v) => v.trim());
        if (!hasAnyLabel) {
            notify(t('settings.labelRequired'), { severity: 'warning' });
            return;
        }

        const id = generateCustomId();
        const trimmedLabels = {};
        Object.entries(newItemLabels).forEach(([lang, val]) => {
            if (val.trim()) trimmedLabels[lang] = val.trim();
        });

        setDebateStages((prev) => ({ ...prev, [id]: newItemTime }));
        setTimerSettings((prev) => ({ ...prev, [id]: newItemMode }));
        setStageLabels((prev) => ({ ...prev, [id]: trimmedLabels }));
        setStageOrder((prev) => [...prev, id]);

        setNewItemLabels({ ...EMPTY_LABELS });
        setNewItemTime(60);
        setNewItemMode('single');
    };

    const deleteTimerItem = async (itemName) => {
        const accepted = await confirm({
            title: t('settings.confirmTitle'),
            message: t('settings.confirmDelete', {
                name: stageDisplayName(t, itemName, stageLabels, i18n.language),
            }),
            confirmColor: 'error',
            confirmLabel: t('common.delete'),
        });
        if (!accepted) return;

        const newDebateStages = { ...debateStages };
        const newTimerSettings = { ...timerSettings };
        const newStageLabels = { ...stageLabels };
        const newStageGrace = { ...stageGrace };
        const newStageAutoAdvance = { ...stageAutoAdvance };
        const newStagePid = { ...stagePid };

        delete newDebateStages[itemName];
        delete newTimerSettings[itemName];
        delete newStageLabels[itemName];
        delete newStageGrace[itemName];
        delete newStageAutoAdvance[itemName];

        setDebateStages(newDebateStages);
        setTimerSettings(newTimerSettings);
        setStageLabels(newStageLabels);
        setStageGrace(newStageGrace);
        delete newStagePid[itemName];
        setStageAutoAdvance(newStageAutoAdvance);
        setStagePid(newStagePid);
        setStageOrder((prev) => prev.filter((stage) => stage !== itemName));
    };

    const handleDragStart = (e, itemName) => {
        setDraggedItem(itemName);
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDragOver = (e, itemName) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setDragOverItem(itemName);
    };

    const handleDragLeave = () => { setDragOverItem(null); };

    const handleDrop = (e, dropTargetItem) => {
        e.preventDefault();
        if (!draggedItem || draggedItem === dropTargetItem) {
            setDraggedItem(null);
            setDragOverItem(null);
            return;
        }
        const currentOrder = [...stageOrder];
        const draggedIndex = currentOrder.indexOf(draggedItem);
        const targetIndex = currentOrder.indexOf(dropTargetItem);
        currentOrder.splice(draggedIndex, 1);
        currentOrder.splice(targetIndex, 0, draggedItem);
        setStageOrder(currentOrder);
        setDraggedItem(null);
        setDragOverItem(null);
    };

    const handleDragEnd = () => {
        setDraggedItem(null);
        setDragOverItem(null);
    };

    const moveItemUp = (itemName) => {
        const currentOrder = [...stageOrder];
        const index = currentOrder.indexOf(itemName);
        if (index > 0) {
            [currentOrder[index], currentOrder[index - 1]] = [currentOrder[index - 1], currentOrder[index]];
            setStageOrder(currentOrder);
        }
    };

    const moveItemDown = (itemName) => {
        const currentOrder = [...stageOrder];
        const index = currentOrder.indexOf(itemName);
        if (index < currentOrder.length - 1) {
            [currentOrder[index], currentOrder[index + 1]] = [currentOrder[index + 1], currentOrder[index]];
            setStageOrder(currentOrder);
        }
    };

    const displayName = (stage) =>
        stageDisplayName(t, stage, stageLabels, i18n.language);

    const orderedStages = getOrderedStages();

    return {
        // form state
        debateStages,
        timerSettings,
        stageLabels,
        stageOrder,
        stageGrace,
        stageAutoAdvance,
        teamNames,
        stagePid,
        pidOptions,
        pidAnchor,
        pidStage,
        configurationNames,
        selectedConfigName,
        newTemplateName,
        newItemLabels,
        newItemTime,
        newItemMode,
        draggedItem,
        dragOverItem,
        shareEnabled,
        shareToken,
        shareBusy,
        isPublic,
        visibilityBusy,
        creditName,
        orderedStages,
        displayShareUrl,
        // setters the cards need directly
        setNewTemplateName,
        setNewItemLabels,
        setNewItemTime,
        setNewItemMode,
        setTeamNames,
        setPidAnchor,
        setPidStage,
        setPidOptions,
        setCreditName,
        // dirty tracking
        isDirty,
        // actions
        handleTemplateSelect,
        createTemplate,
        deleteTemplate,
        handleVisibilityToggle,
        handleCreditCommit,
        handleShareToggle,
        handleShareRotate,
        copyShareLink,
        handleDebateStageChange,
        handleTimerSettingChange,
        handleGraceChange,
        handleAutoAdvanceChange,
        updateStagePid,
        closePidPopover,
        saveChanges,
        loadLocalSettings,
        addTimerItem,
        deleteTimerItem,
        handleDragStart,
        handleDragOver,
        handleDragLeave,
        handleDrop,
        handleDragEnd,
        moveItemUp,
        moveItemDown,
        displayName,
    };
}
