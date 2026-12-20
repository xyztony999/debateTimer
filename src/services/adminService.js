import { apiClient, toServiceError } from './apiClient';

export async function listUsers() {
    try {
        const { data, status } = await apiClient.get('/api/admin/users');
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return { success: true, data: data.data || [] };
    } catch (error) {
        return toServiceError(error, 'List users');
    }
}

export async function createUser(payload) {
    try {
        const { data, status } = await apiClient.post('/api/admin/users', payload);
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Create user');
    }
}

export async function updateUser(id, payload) {
    try {
        const { data, status } = await apiClient.patch(`/api/admin/users/${encodeURIComponent(id)}`, payload);
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Update user');
    }
}

export async function deleteUser(id) {
    try {
        const { data, status } = await apiClient.delete(`/api/admin/users/${encodeURIComponent(id)}`);
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Delete user');
    }
}

export async function listAllConfigurations() {
    try {
        const { data, status } = await apiClient.get('/api/admin/configurations');
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return { success: true, data: data.data || [] };
    } catch (error) {
        return toServiceError(error, 'List configurations');
    }
}

export async function getRegistrationSetting() {
    try {
        const { data, status } = await apiClient.get('/api/admin/settings/registration');
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Get registration setting');
    }
}

export async function updateRegistrationSetting(registrationOpen) {
    try {
        const { data, status } = await apiClient.put('/api/admin/settings/registration', {
            registrationOpen,
        });
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Update registration setting');
    }
}

export async function deleteConfigurationById(id) {
    try {
        const { data, status } = await apiClient.delete(
            `/api/admin/configurations/${encodeURIComponent(id)}`,
        );
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Delete configuration');
    }
}

/**
 * Administrator recovery for an account that lost its authenticator and used
 * up its recovery codes (R20 D57). Not allowed on the administrator's own
 * account, and only for accounts with two-step verification on. The account
 * is signed out everywhere.
 */
export async function resetTotp(userId) {
    try {
        const { data, status } = await apiClient.post('/api/admin/totp/reset', { userId });
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Reset two-step verification');
    }
}

/**
 * Issues a one-time password-reset link for another account (R23, D-01 A8).
 * The plain link exists once — in this response — and nothing of it is
 * stored server-side beyond its hash; issuing does not change the password
 * or touch the target's sessions. Not allowed on the administrator's own
 * account (the server script is that way out).
 */
export async function issuePasswordResetLink(userId) {
    try {
        const { data, status } = await apiClient.post('/api/admin/password-reset/issue', { userId });
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Issue password reset link');
    }
}

/**
 * The overview area's one aggregate read (R24, D-01 A10): seven status items
 * the server gathers live, read-only. Any source failing fails the whole
 * answer with 500 — the area shows its retry, not half the numbers.
 */
export async function getOverviewSummary() {
    try {
        const { data, status } = await apiClient.get('/api/admin/overview/summary');
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Get overview summary');
    }
}
