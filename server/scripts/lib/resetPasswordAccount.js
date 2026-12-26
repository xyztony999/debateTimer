/**
 * Break-glass reset of one account's password (R23, D-01 FR-9 / A9).
 *
 * For the operator on the server itself: there is only one administrator
 * online, and an administrator can never issue a reset link to their own
 * account — so when that account's password is lost, the only way back in is
 * this command-line action, which requires shell access to the server. The
 * new password comes in through the interactive prompt (never argv, so it
 * stays out of the shell history). The reset signs the account out
 * everywhere, drops an in-flight email verification with it (S-01 I17) and is
 * recorded in the audit log like any other reset.
 */
import { hashPassword, normalizeUsername, validatePassword } from '../../lib/password.js';
import { CONSENT, recordAudit } from '../../lib/auditLog.js';

/**
 * Piped stdin (automation) can only be read once: after EOF no readline
 * interface can ask another question, so the whole input is read up front
 * and split into lines. Handles CRLF and tolerates a trailing newline.
 */
export function splitPipedLines(text) {
    const lines = String(text ?? '').split(/\r\n|\r|\n/);
    if (lines.length > 0 && lines[lines.length - 1] === '') {
        lines.pop();
    }
    return lines;
}

/**
 * Assigns the piped lines to the prompts in the order they would have been
 * asked. Without `skipConfirm`: username confirmation, new password, repeat;
 * with it: new password, repeat. `missing` names the first prompt that ran
 * out of input — the caller must stop before touching anything. Lines are
 * used verbatim; only the username confirmation is trimmed/lowercased by the
 * caller, exactly as the interactive prompt does.
 */
export function assignPipedAnswers(lines, { skipConfirm = false } = {}) {
    const prompts = skipConfirm
        ? ['password', 'repeat']
        : ['confirm', 'password', 'repeat'];
    const answers = {};
    let missing = null;
    prompts.forEach((name, index) => {
        if (index < lines.length) {
            answers[name] = lines[index];
        } else if (missing === null) {
            missing = name;
        }
    });
    return { answers, missing };
}

/**
 * @param {string} rawPassword  the new password, read interactively
 * @returns {{ok: boolean, reason?: 'not_found'|'invalid_password', message?: string, username: string, userId?: object, sessionsDestroyed?: number}}
 */
export async function resetPasswordByUsername({ users, sessions, auditLogs }, rawUsername, rawPassword) {
    const username = normalizeUsername(rawUsername);
    const user = await users.findOne({ username });
    if (!user) {
        return { ok: false, reason: 'not_found', username };
    }
    // The very same rule the sign-up form enforces (S-01 §2/§5.2).
    const passwordError = validatePassword(rawPassword);
    if (passwordError) {
        return { ok: false, reason: 'invalid_password', message: passwordError, username };
    }

    const passwordHash = await hashPassword(rawPassword);
    // One update carries the whole fact: new password, any active reset link
    // consumed, any pending email verification dropped with it, and (R27
    // D330) every passkey cleared — the authenticator binding stays.
    await users.updateOne({ _id: user._id }, {
        $set: { passwordHash },
        $unset: { passwordReset: '', emailPending: '', passkeys: '' },
    });
    const signedOut = await sessions.deleteMany({ userId: user._id });

    await recordAudit(auditLogs, {
        type: 'password_reset_completed',
        result: 'success',
        consent: CONSENT.SYSTEM,
        req: null,
        actorUserId: null,
        subjectUserId: user._id,
        detail: { channel: 'script' },
    });
    return {
        ok: true,
        username,
        userId: user._id,
        sessionsDestroyed: signedOut?.deletedCount ?? 0,
    };
}
