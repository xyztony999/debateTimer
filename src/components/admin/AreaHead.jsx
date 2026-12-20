import React from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';

/**
 * An area page's head: the h6 title that names itself after the nav item,
 * plus the one-line subtitle promoted from the card that used to sit here
 * (admin-page v2.0 §4.0 区域页头).
 */
export default function AreaHead({ titleKey, descKey }) {
    const { t } = useTranslation();
    return (
        <Box sx={{ mb: 3 }}>
            <Typography variant="h6" component="h2" sx={{ fontWeight: 500 }}>
                {t(titleKey)}
            </Typography>
            {descKey ? (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {t(descKey)}
                </Typography>
            ) : null}
        </Box>
    );
}
