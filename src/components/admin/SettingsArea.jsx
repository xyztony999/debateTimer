import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import {
    getRegistrationSetting,
    updateRegistrationSetting,
} from '../../services/adminService';
import { formatDateTime } from '../../utils/dateTime';
import { useUnsavedGuard } from './unsavedGuard';
import AreaHead from './AreaHead';
import SiteBrandingCard from './SiteBrandingCard';

/**
 * The "Site settings" area (admin-page v2.0 §5.2 → v4.0: two cards): the
 * open-registration switch with its provenance line (§5.2, unchanged — a
 * switch that saves at once), then the site branding form (§5.5, one whole-
 * record save). The two cards do not depend on each other; only the branding
 * form joins the area's unsaved-changes guard (FX-098) — the switch saves
 * immediately and never asks.
 */
export default function SettingsArea() {
    const { t, i18n } = useTranslation();
    const guard = useUnsavedGuard();

    const [registration, setRegistration] = useState(null);
    const [regBusy, setRegBusy] = useState(false);
    const [error, setError] = useState('');

    // The area-level guard slot (FX-098): the branding card places its own
    // check in it, the exits (back link, app bar, sign-out) ask first.
    const brandingGuardRef = useRef(null);
    useEffect(() => {
        if (!guard) {
            return undefined;
        }
        guard.setGuard(async () => {
            const check = brandingGuardRef.current;
            if (typeof check === 'function' && !(await check())) {
                return false;
            }
            return true;
        });
        return () => guard.setGuard(null);
    }, [guard]);

    const refresh = useCallback(async () => {
        const result = await getRegistrationSetting();
        if (!result.success) {
            setError(result.message);
            return;
        }
        setError('');
        setRegistration(result.data);
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    // Controlled switch: the checked value only moves after the PUT succeeds,
    // so a failed request springs the toggle back to the stored state.
    const handleRegistrationToggle = async (nextOpen) => {
        setRegBusy(true);
        const result = await updateRegistrationSetting(nextOpen);
        setRegBusy(false);
        if (!result.success) {
            setError(result.message);
            return;
        }
        setRegistration(result.data);
    };

    // Who last moved the registration switch, or that nobody has (the server
    // default is in force). Says nothing when an admin-set value has no time.
    const registrationNote = registration?.source === 'admin' && registration.updatedAt
        ? t('admin.regLastChanged', {
            name: registration.updatedBy || '—',
            time: formatDateTime(registration.updatedAt, i18n.language),
        })
        : registration?.source === 'env'
            ? t('admin.regNeverSet', {
                state: registration.registrationOpen ? t('admin.stateOpen') : t('admin.stateClosed'),
            })
            : '';

    return (
        <Box>
            <AreaHead titleKey="admin.nav.settings" descKey="admin.registrationDesc" />
            {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
            <Card>
                <CardContent>
                    <FormControlLabel
                        control={(
                            <Switch
                                checked={Boolean(registration?.registrationOpen)}
                                disabled={regBusy || !registration}
                                onChange={(e) => handleRegistrationToggle(e.target.checked)}
                            />
                        )}
                        label={registration?.registrationOpen
                            ? t('admin.registrationOn')
                            : t('admin.registrationOff')}
                    />
                    {registrationNote
                        ? (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                                {registrationNote}
                            </Typography>
                        )
                        : null}
                </CardContent>
            </Card>

            <SiteBrandingCard guardRef={brandingGuardRef} />
        </Box>
    );
}
