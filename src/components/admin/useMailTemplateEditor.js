import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFeedback } from '../../context/FeedbackContext';
import { resetMailTemplate, saveMailTemplate } from '../../services/mailTemplateService';
import {
    MAIL_LINK_TOKEN,
    buildMailPreviewDocument,
    mailLinkPlaceholderHtml,
    mailTemplateSaveReadiness,
    savedHtmlDiffers,
} from '../../utils/mailTemplates';

/** Quiet time after the last keystroke before the sandbox preview refreshes. */
const PREVIEW_DEBOUNCE_MS = 500;

/**
 * One mail template's editing view (admin-page v2.0 §4.11, FX-42a~42k). The
 * hook owns the two fields (subject, HTML body), the sandbox preview built
 * from them after a 500 ms pause, the save/restore-default actions against
 * MAIL-TPL-SAVE/RESET, and the unsaved-change question every exit asks.
 *
 * The component rendering it is keyed by the template's composite key, so a
 * change of template starts a fresh hook instead of carrying fields over.
 * `onUpdated` feeds the saved/restored content back into the area's list so
 * the "modified" marks stay true without a re-read.
 */
export function useMailTemplateEditor({ row, onUpdated }) {
    const { t } = useTranslation();
    const { notify, confirm } = useFeedback();

    const initialSubject = row?.subject ?? '';
    const initialHtml = row?.html ?? '';

    const [subject, setSubject] = useState(initialSubject);
    const [html, setHtml] = useState(initialHtml);
    const [busy, setBusy] = useState(false);
    const [serverError, setServerError] = useState('');
    // Set once a save was tried without the link; the sentence stays until the
    // link is back or the save goes through (FX-42f).
    const [askedWithoutLink, setAskedWithoutLink] = useState(false);
    // True when the server sanitized content away on the last save (FX-42g).
    const [sanitized, setSanitized] = useState(false);

    const snapshotRef = useRef({ subject: initialSubject, html: initialHtml });

    const readiness = mailTemplateSaveReadiness(subject, html);

    const isDirty = () => (
        subject !== snapshotRef.current.subject || html !== snapshotRef.current.html
    );

    /**
     * Every exit from the editing view runs this first: with unsaved changes
     * it asks, in the interface language, and only a positive answer leaves
     * (FX-42i). A refresh or tab close is caught by the browser's own dialog.
     */
    const confirmDiscard = async () => {
        if (!isDirty()) {
            return true;
        }
        return confirm({
            title: t('admin.mail.unsavedTitle'),
            message: t('admin.mail.unsavedBody'),
            confirmLabel: t('admin.mail.unsavedLeave'),
            cancelLabel: t('admin.mail.unsavedStay'),
            confirmColor: 'error',
        });
    };

    // The sandbox preview trails the typing: it refreshes after the pause, so
    // it is built from this quiet copy, never mid-word. Rendered inside an
    // iframe with `sandbox` (no allow-scripts) via srcDoc — nothing of the
    // edited HTML touches the page's own document.
    const [previewHtml, setPreviewHtml] = useState(initialHtml);
    useEffect(() => {
        const timer = setTimeout(() => setPreviewHtml(html), PREVIEW_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [html]);

    const previewDocument = useMemo(() => buildMailPreviewDocument({
        html: previewHtml,
        placeholderHtml: mailLinkPlaceholderHtml(t('admin.mail.placeholderPreview', { link: MAIL_LINK_TOKEN })),
    }), [previewHtml, t]);

    const applySaved = (next) => {
        const subjectNow = typeof next?.subject === 'string' ? next.subject : snapshotRef.current.subject;
        const htmlNow = typeof next?.html === 'string' ? next.html : snapshotRef.current.html;
        snapshotRef.current = { subject: subjectNow, html: htmlNow };
        setSubject(subjectNow);
        setHtml(htmlNow);
        setAskedWithoutLink(false);
        onUpdated?.(next);
    };

    const save = async () => {
        if (!readiness.ready) {
            if (!readiness.hasLink) {
                setAskedWithoutLink(true);
            }
            return;
        }
        setServerError('');
        setBusy(true);
        const submittedHtml = html;
        const result = await saveMailTemplate({
            type: row.type,
            language: row.language,
            subject: subject.trim(),
            html,
        });
        setBusy(false);
        if (!result.success) {
            // Refusals (bad placeholder the front could not foresee, content
            // the sanitizer rejected) show as they are; the input stays.
            setServerError(result.message || t('common.actionFailed'));
            return;
        }
        setSanitized(savedHtmlDiffers(submittedHtml, result.data?.html));
        applySaved(result.data);
        notify(t('admin.mail.saved'), { severity: 'success' });
    };

    const resetToDefault = async () => {
        const accepted = await confirm({
            title: t('settings.confirmTitle'),
            message: t('admin.mail.resetConfirm'),
            confirmColor: 'warning',
        });
        if (!accepted) {
            return;
        }
        setServerError('');
        setBusy(true);
        const result = await resetMailTemplate({ type: row.type, language: row.language });
        setBusy(false);
        if (!result.success) {
            setServerError(result.message || t('common.actionFailed'));
            return;
        }
        setSanitized(false);
        applySaved(result.data);
        notify(t('admin.mail.resetDone'), { severity: 'success' });
    };

    return {
        subject,
        setSubject,
        html,
        setHtml,
        busy,
        serverError,
        askedWithoutLink,
        sanitized,
        readiness,
        isDirty,
        confirmDiscard,
        previewDocument,
        save,
        resetToDefault,
    };
}
