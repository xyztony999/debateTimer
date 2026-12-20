import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Grid from '@mui/material/Grid';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import InputAdornment from '@mui/material/InputAdornment';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import ListItemIcon from '@mui/material/ListItemIcon';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import AddIcon from '@mui/icons-material/Add';
import SaveIcon from '@mui/icons-material/Save';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import TuneIcon from '@mui/icons-material/Tune';
import GroupsIcon from '@mui/icons-material/Groups';
import Popover from '@mui/material/Popover';
import TrainRounded from '@mui/icons-material/TrainRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import { PID_ICONS, PID_ICON_IDS, MARKER_IDS, LINE_COLORS, DEFAULT_LINE_COLOR } from '../config/pidIcons';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import ReorderIcon from '@mui/icons-material/Reorder';
import LinkOutlinedIcon from '@mui/icons-material/LinkOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import { DEFAULT_CONFIGURATION_NAME } from '../config/configConstants';
import { formatStageTime } from './useTemplateEditor';

/**
 * The "Debate templates" tab (S-02 PageSpec cards C1~C6, C8, C9 + the bottom
 * action area, moved as they are): the only tab with a save button, because
 * it is the only one whose edits wait for one. All state and actions come
 * from the shared editor hook above the tabs.
 */
export default function TemplatesTab({ editor, ownerId }) {
    const navigate = useNavigate();
    const { t } = useTranslation();

    return (
        <Stack spacing={3}>
            {ownerId ? (
                <Alert severity="warning">
                    {t('admin.editingOtherUser')}
                </Alert>
            ) : null}

            {/* Template Management */}
            <Card>
                <CardHeader
                    avatar={<FolderOpenIcon color="primary" />}
                    title={t('settings.templateTitle')}
                    subheader={t('settings.templateDesc')}
                />
                <CardContent>
                    <Stack spacing={2.5}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'flex-start' } }}>
                            <FormControl fullWidth size="small">
                                <InputLabel id="template-select-label">
                                    {t('settings.templateCurrent')}
                                </InputLabel>
                                <Select
                                    labelId="template-select-label"
                                    label={t('settings.templateCurrent')}
                                    value={editor.selectedConfigName}
                                    onChange={editor.handleTemplateSelect}
                                >
                                    {editor.configurationNames.map((name) => (
                                        <MenuItem key={name} value={name}>{name}</MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                            <Button
                                variant="outlined"
                                color="error"
                                startIcon={<DeleteOutlinedIcon />}
                                onClick={editor.deleteTemplate}
                                disabled={editor.selectedConfigName === DEFAULT_CONFIGURATION_NAME}
                                title={
                                    editor.selectedConfigName === DEFAULT_CONFIGURATION_NAME
                                        ? t('settings.templateCannotDeleteDefault')
                                        : t('settings.templateDeleteTitle')
                                }
                                sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                            >
                                {t('settings.templateDelete')}
                            </Button>
                        </Stack>

                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'flex-start' } }}>
                            <TextField
                                fullWidth
                                size="small"
                                label={t('settings.templateNewName')}
                                value={editor.newTemplateName}
                                onChange={(e) => editor.setNewTemplateName(e.target.value)}
                                placeholder={t('settings.templateNamePlaceholder')}
                                slotProps={{ htmlInput: { maxLength: 60 } }}
                            />
                            <Button
                                variant="contained"
                                startIcon={<AddIcon />}
                                onClick={editor.createTemplate}
                                sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                            >
                                {t('settings.templateCreate')}
                            </Button>
                        </Stack>

                        {/* 常驻说明文字用 role="status"（读屏礼貌播报），不用 MUI 默认的
                            role="alert"——alert 只留给真正的告警（如上方「代编辑」横幅）。 */}
                        <Alert severity="info" variant="outlined" role="status">
                            {t('settings.templateHint')}
                        </Alert>
                    </Stack>
                </CardContent>
            </Card>

            <Card>
                <CardHeader
                    avatar={<LinkOutlinedIcon color="primary" />}
                    title={t('share.title')}
                    subheader={t('share.desc')}
                />
                <CardContent>
                    <Stack spacing={2}>
                        <FormControlLabel
                            control={(
                                <Switch
                                    checked={editor.shareEnabled}
                                    disabled={editor.shareBusy || !editor.selectedConfigName}
                                    onChange={(e) => editor.handleShareToggle(e.target.checked)}
                                />
                            )}
                            label={editor.shareEnabled ? t('share.enabled') : t('share.disabled')}
                        />
                        {editor.shareEnabled && editor.displayShareUrl ? (
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
                                <TextField
                                    fullWidth
                                    size="small"
                                    label={t('share.url')}
                                    value={editor.displayShareUrl}
                                    slotProps={{ htmlInput: { readOnly: true } }}
                                />
                                <Button
                                    variant="outlined"
                                    startIcon={<ContentCopyIcon />}
                                    onClick={editor.copyShareLink}
                                    sx={{ flexShrink: 0 }}
                                >
                                    {t('share.copy')}
                                </Button>
                                <Button
                                    variant="outlined"
                                    disabled={editor.shareBusy}
                                    onClick={editor.handleShareRotate}
                                    sx={{ flexShrink: 0 }}
                                >
                                    {t('share.rotate')}
                                </Button>
                            </Stack>
                        ) : (
                            <Alert severity="info" variant="outlined" role="status">{t('share.hint')}</Alert>
                        )}
                        <Stack
                            direction={{ xs: 'column', sm: 'row' }}
                            spacing={1}
                            sx={{
                                alignItems: { sm: 'center' },
                                justifyContent: 'space-between',
                                borderTop: '1px solid',
                                borderColor: 'divider',
                                pt: 2,
                            }}
                        >
                            <FormControlLabel
                                control={(
                                    <Switch
                                        checked={editor.isPublic}
                                        disabled={editor.visibilityBusy || !editor.selectedConfigName}
                                        onChange={(e) => editor.handleVisibilityToggle(e.target.checked)}
                                    />
                                )}
                                label={editor.isPublic ? t('settings.published') : t('settings.publishToGallery')}
                            />
                            {editor.isPublic ? (
                                <TextField
                                    size="small"
                                    label={t('settings.creditName')}
                                    placeholder={t('settings.creditNameHint')}
                                    value={editor.creditName}
                                    disabled={editor.visibilityBusy}
                                    onChange={(e) => editor.setCreditName(e.target.value)}
                                    onBlur={editor.handleCreditCommit}
                                    slotProps={{ htmlInput: { maxLength: 20 } }}
                                    sx={{ maxWidth: 220 }}
                                />
                            ) : null}
                            <Button size="small" onClick={() => navigate('/gallery')}>
                                🌐 {t('gallery.title')}
                            </Button>
                        </Stack>
                    </Stack>
                </CardContent>
            </Card>

            {/* Duration Settings */}
            <Card>
                <CardHeader
                    avatar={<AccessTimeIcon color="primary" />}
                    title={t('settings.durationTitle')}
                    subheader={t('settings.durationDesc')}
                />
                <CardContent>
                    <Grid container spacing={2}>
                        {editor.orderedStages.map((stage) => (
                            <Grid key={stage} size={{ xs: 12, sm: 6, md: 4 }}>
                                <TextField
                                    fullWidth
                                    size="small"
                                    type="number"
                                    label={editor.displayName(stage)}
                                    value={editor.debateStages[stage] ?? 0}
                                    onChange={(e) => editor.handleDebateStageChange(stage, parseInt(e.target.value, 10) || 0)}
                                    slotProps={{
                                        htmlInput: { min: 0, max: 3600 },
                                        input: {
                                            endAdornment: (
                                                <InputAdornment position="end">
                                                    <Chip
                                                        size="small"
                                                        label={formatStageTime(editor.debateStages[stage] || 0)}
                                                        color="primary"
                                                        variant="outlined"
                                                    />
                                                </InputAdornment>
                                            ),
                                        },
                                    }}
                                />
                            </Grid>
                        ))}
                    </Grid>
                </CardContent>
            </Card>

            {/* Timer Mode */}
            <Card>
                <CardHeader
                    avatar={<TuneIcon color="primary" />}
                    title={t('settings.modeTitle')}
                    subheader={t('settings.modeDesc')}
                />
                <CardContent>
                    <Grid container spacing={2}>
                        {editor.orderedStages.map((stage) => (
                            <Grid key={stage} size={{ xs: 12, sm: 6, md: 4 }}>
                                <Stack direction="column" spacing={1}>
                                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                        <FormControl fullWidth size="small">
                                            <InputLabel id={`mode-${stage}`}>{editor.displayName(stage)}</InputLabel>
                                            <Select
                                                labelId={`mode-${stage}`}
                                                label={editor.displayName(stage)}
                                                value={editor.timerSettings[stage] || 'single'}
                                                onChange={(e) => editor.handleTimerSettingChange(stage, e.target.value)}
                                            >
                                                <MenuItem value="single">{t('settings.singleTimer')}</MenuItem>
                                                <MenuItem value="double">{t('settings.doubleTimer')}</MenuItem>
                                                <MenuItem value="free">{t('settings.freeTimer')}</MenuItem>
                                            </Select>
                                        </FormControl>
                                        <Tooltip title={t('settings.pidStage')}>
                                            <IconButton
                                                size="small"
                                                onClick={(event) => {
                                                    editor.setPidAnchor(event.currentTarget);
                                                    editor.setPidStage(stage);
                                                }}
                                            >
                                                <TrainRounded fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                        <Tooltip title={t('settings.deleteItemTitle')}>
                                            <IconButton
                                                color="error"
                                                onClick={() => editor.deleteTimerItem(stage)}
                                                aria-label={t('settings.deleteItemTitle')}
                                            >
                                                <DeleteOutlinedIcon />
                                            </IconButton>
                                        </Tooltip>
                                    </Stack>
                                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                                        <TextField
                                            size="small"
                                            type="number"
                                            label={t('settings.graceSeconds')}
                                            value={editor.stageGrace[stage] ?? 0}
                                            onChange={(e) => editor.handleGraceChange(stage, e.target.value)}
                                            slotProps={{ htmlInput: { min: 0, max: 300 } }}
                                            sx={{ minWidth: 110 }}
                                        />
                                        <Stack direction="row" spacing={0.5} sx={{ flexGrow: 1, alignItems: 'center' }}>
                                            <Switch
                                                size="small"
                                                checked={Boolean(editor.stageAutoAdvance[stage])}
                                                onChange={(e) => editor.handleAutoAdvanceChange(stage, e.target.checked)}
                                                inputProps={{ 'aria-label': t('settings.autoAdvance') }}
                                            />
                                            <Typography variant="caption" color="text.secondary">
                                                {t('settings.autoAdvance')}
                                            </Typography>
                                        </Stack>
                                    </Stack>
                                </Stack>
                            </Grid>
                        ))}
                    </Grid>
                </CardContent>
            </Card>

            {/* Team Names */}
            <Card>
                <CardHeader
                    avatar={<GroupsIcon color="primary" />}
                    title={t('settings.teamNames')}
                    subheader={t('settings.teamNamesDesc')}
                />
                <CardContent>
                    <Grid container spacing={2}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <TextField
                                fullWidth
                                size="small"
                                label={t('settings.teamAff')}
                                value={editor.teamNames.aff}
                                onChange={(e) => editor.setTeamNames((prev) => ({ ...prev, aff: e.target.value }))}
                                slotProps={{ htmlInput: { maxLength: 20 } }}
                                placeholder={t('timer.affirmative')}
                            />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <TextField
                                fullWidth
                                size="small"
                                label={t('settings.teamNeg')}
                                value={editor.teamNames.neg}
                                onChange={(e) => editor.setTeamNames((prev) => ({ ...prev, neg: e.target.value }))}
                                slotProps={{ htmlInput: { maxLength: 20 } }}
                                placeholder={t('timer.negative')}
                            />
                        </Grid>
                    </Grid>
                </CardContent>
            </Card>

            {/* PID Timeline (S-01-07) */}
            <Card>
                <CardHeader
                    avatar={<TrainRounded color="primary" />}
                    title={t('settings.pidTitle')}
                    subheader={t('settings.pidDesc')}
                />
                <CardContent>
                    <Stack spacing={2}>
                        <Typography variant="caption" color="text.secondary">
                            {t('settings.pidMarker')}
                        </Typography>
                        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                            {MARKER_IDS.map((id) => {
                                const MarkerIcon = PID_ICONS[id];
                                const selected = (editor.pidOptions.marker || 'train') === id;
                                return (
                                    <IconButton
                                        key={id}
                                        size="small"
                                        color={selected ? 'primary' : 'default'}
                                        onClick={() => editor.setPidOptions((prev) => ({
                                            ...prev,
                                            marker: id === 'train' ? '' : id,
                                        }))}
                                        sx={{ border: (theme) => `1px solid ${selected ? theme.palette.primary.main : theme.palette.divider}` }}
                                    >
                                        <MarkerIcon fontSize="small" />
                                    </IconButton>
                                );
                            })}
                        </Stack>
                        <Typography variant="caption" color="text.secondary">
                            {t('settings.pidLineColor')}
                        </Typography>
                        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                            {LINE_COLORS.map((color) => {
                                const selected = (editor.pidOptions.lineColor || DEFAULT_LINE_COLOR) === color;
                                return (
                                    <IconButton
                                        key={color}
                                        size="small"
                                        onClick={() => editor.setPidOptions((prev) => ({
                                            ...prev,
                                            lineColor: color === DEFAULT_LINE_COLOR ? '' : color,
                                        }))}
                                        sx={{
                                            bgcolor: color,
                                            width: 32,
                                            height: 32,
                                            border: (theme) => `2px solid ${selected ? theme.palette.text.primary : 'transparent'}`,
                                        }}
                                    />
                                );
                            })}
                        </Stack>
                    </Stack>
                </CardContent>
            </Card>

            {/* Add Stage */}
            <Card>
                <CardHeader
                    avatar={<AddIcon color="primary" />}
                    title={t('settings.addTitle')}
                    subheader={t('settings.addDesc')}
                />
                <CardContent>
                    <Stack spacing={2.5}>
                        <Grid container spacing={2}>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <TextField
                                    fullWidth
                                    size="small"
                                    label={t('settings.labelZh')}
                                    value={editor.newItemLabels['zh-Hans']}
                                    onChange={(e) => editor.setNewItemLabels((prev) => ({ ...prev, 'zh-Hans': e.target.value }))}
                                    placeholder={t('settings.placeholderLabelZh')}
                                    slotProps={{ htmlInput: { maxLength: 40 } }}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <TextField
                                    fullWidth
                                    size="small"
                                    label={t('settings.labelEn')}
                                    value={editor.newItemLabels.en}
                                    onChange={(e) => editor.setNewItemLabels((prev) => ({ ...prev, en: e.target.value }))}
                                    placeholder={t('settings.placeholderLabelEn')}
                                    slotProps={{ htmlInput: { maxLength: 40 } }}
                                />
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                                <TextField
                                    fullWidth
                                    size="small"
                                    label={t('settings.labelFr')}
                                    value={editor.newItemLabels['fr-CA']}
                                    onChange={(e) => editor.setNewItemLabels((prev) => ({ ...prev, 'fr-CA': e.target.value }))}
                                    placeholder={t('settings.placeholderLabelFr')}
                                    slotProps={{ htmlInput: { maxLength: 40 } }}
                                />
                            </Grid>
                        </Grid>

                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
                            <TextField
                                size="small"
                                type="number"
                                label={t('settings.durationSeconds')}
                                value={editor.newItemTime}
                                onChange={(e) => editor.setNewItemTime(parseInt(e.target.value, 10) || 0)}
                                slotProps={{ htmlInput: { min: 1, max: 3600 } }}
                                sx={{ minWidth: 160 }}
                            />
                            <FormControl size="small" sx={{ minWidth: 180 }}>
                                <InputLabel id="new-item-mode-label">{t('settings.timerMode')}</InputLabel>
                                <Select
                                    labelId="new-item-mode-label"
                                    label={t('settings.timerMode')}
                                    value={editor.newItemMode}
                                    onChange={(e) => editor.setNewItemMode(e.target.value)}
                                >
                                    <MenuItem value="single">{t('settings.singleTimer')}</MenuItem>
                                    <MenuItem value="double">{t('settings.doubleTimer')}</MenuItem>
                                    <MenuItem value="free">{t('settings.freeTimer')}</MenuItem>
                                </Select>
                            </FormControl>
                            <Button
                                variant="contained"
                                startIcon={<AddIcon />}
                                onClick={editor.addTimerItem}
                            >
                                {t('settings.addButton')}
                            </Button>
                        </Stack>
                    </Stack>
                </CardContent>
            </Card>

            {/* Order */}
            <Card>
                <CardHeader
                    avatar={<ReorderIcon color="primary" />}
                    title={t('settings.orderTitle')}
                    subheader={t('settings.orderDesc')}
                />
                <CardContent sx={{ pt: 0 }}>
                    <List disablePadding>
                        {editor.orderedStages.map((stage, index) => (
                            <React.Fragment key={stage}>
                                {index > 0 && <Divider component="li" />}
                                <ListItem
                                    draggable
                                    onDragStart={(e) => editor.handleDragStart(e, stage)}
                                    onDragOver={(e) => editor.handleDragOver(e, stage)}
                                    onDragLeave={editor.handleDragLeave}
                                    onDrop={(e) => editor.handleDrop(e, stage)}
                                    onDragEnd={editor.handleDragEnd}
                                    sx={{
                                        bgcolor: editor.dragOverItem === stage
                                            ? 'action.hover'
                                            : editor.draggedItem === stage
                                                ? 'action.selected'
                                                : 'transparent',
                                        borderRadius: 1,
                                        cursor: 'grab',
                                        py: 1.25,
                                    }}
                                    secondaryAction={(
                                        <Stack direction="row" spacing={0.5}>
                                            <Tooltip title={t('settings.moveUp')}>
                                                <span>
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => editor.moveItemUp(stage)}
                                                        disabled={index === 0}
                                                        aria-label={t('settings.moveUp')}
                                                    >
                                                        <KeyboardArrowUpIcon />
                                                    </IconButton>
                                                </span>
                                            </Tooltip>
                                            <Tooltip title={t('settings.moveDown')}>
                                                <span>
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => editor.moveItemDown(stage)}
                                                        disabled={index === editor.orderedStages.length - 1}
                                                        aria-label={t('settings.moveDown')}
                                                    >
                                                        <KeyboardArrowDownIcon />
                                                    </IconButton>
                                                </span>
                                            </Tooltip>
                                        </Stack>
                                    )}
                                >
                                    <ListItemIcon sx={{ minWidth: 36 }}>
                                        <Chip size="small" label={index + 1} color="primary" />
                                    </ListItemIcon>
                                    <ListItemIcon sx={{ minWidth: 36, color: 'text.secondary' }}>
                                        <DragIndicatorIcon fontSize="small" />
                                    </ListItemIcon>
                                    <ListItemText
                                        primary={editor.displayName(stage)}
                                        secondary={`${formatStageTime(editor.debateStages[stage] || 0)} · ${
                                            editor.timerSettings[stage] === 'double'
                                                ? t('settings.doubleTimer')
                                                : editor.timerSettings[stage] === 'free'
                                                    ? t('settings.freeTimer')
                                                    : t('settings.singleTimer')
                                        }`}
                                    />
                                </ListItem>
                            </React.Fragment>
                        ))}
                    </List>
                    <Alert severity="info" variant="outlined" role="status" sx={{ mt: 2 }}>
                        {t('settings.orderHint')}
                    </Alert>
                </CardContent>
            </Card>

            <Popover
                open={Boolean(editor.pidAnchor)}
                anchorEl={editor.pidAnchor}
                onClose={editor.closePidPopover}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            >
                <Box sx={{ p: 2, maxWidth: 340 }}>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>
                        {editor.pidStage ? editor.displayName(editor.pidStage) : ''}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                        {t('settings.pidIcon')}
                    </Typography>
                    <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', mb: 1.5, mt: 0.5 }}>
                        <IconButton
                            size="small"
                            color={!editor.stagePid[editor.pidStage]?.icon ? 'primary' : 'default'}
                            onClick={() => editor.pidStage && editor.updateStagePid(editor.pidStage, { icon: '' })}
                            title={t('settings.pidIconAuto')}
                        >
                            <AutoAwesomeRoundedIcon fontSize="small" />
                        </IconButton>
                        {PID_ICON_IDS.map((id) => {
                            const Icon = PID_ICONS[id];
                            const selected = editor.stagePid[editor.pidStage]?.icon === id;
                            return (
                                <IconButton
                                    key={id}
                                    size="small"
                                    color={selected ? 'primary' : 'default'}
                                    onClick={() => editor.pidStage && editor.updateStagePid(editor.pidStage, { icon: id })}
                                    sx={{ border: (theme) => `1px solid ${selected ? theme.palette.primary.main : 'transparent'}` }}
                                >
                                    <Icon fontSize="small" />
                                </IconButton>
                            );
                        })}
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                        {t('settings.pidStation')}
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
                        {['auto', 'interchange', 'normal'].map((type) => {
                            const selected = (editor.stagePid[editor.pidStage]?.station || 'auto') === type;
                            return (
                                <Button
                                    key={type}
                                    size="small"
                                    variant={selected ? 'contained' : 'outlined'}
                                    onClick={() => editor.pidStage && editor.updateStagePid(editor.pidStage, { station: type === 'auto' ? '' : type })}
                                >
                                    {t('settings.pidStation_' + type)}
                                </Button>
                            );
                        })}
                    </Stack>
                </Box>
            </Popover>

            {/* Actions — the save button belongs to this tab alone (FX-15b). */}
            <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                sx={{ justifyContent: 'center', pt: 1, pb: 2 }}
            >
                <Button
                    variant="outlined"
                    size="large"
                    startIcon={<RestartAltIcon />}
                    onClick={editor.loadLocalSettings}
                >
                    {t('settings.resetDefault')}
                </Button>
                <Button
                    variant="contained"
                    color="success"
                    size="large"
                    startIcon={<SaveIcon />}
                    onClick={editor.saveChanges}
                >
                    {t('settings.save')}
                </Button>
            </Stack>
        </Stack>
    );
}
