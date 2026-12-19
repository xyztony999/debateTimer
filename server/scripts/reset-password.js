#!/usr/bin/env node
/**
 * Reset one account's password, from the server (R23, D-01 A9 / FR-9).
 *
 * The online deployment has a single administrator, and an administrator can
 * never issue a password-reset link to their own account — so when that
 * account's password is lost there is no screen left that can help. This
 * needs shell access to the API server; that out-of-band access is the
 * authority for the reset. The account is signed out everywhere, an in-flight
 * email verification is dropped with it, and the reset is written to the
 * audit log (channel "script").
 *
 * The new password is read TWICE. It is never echoed and never passed as a
 * command-line argument, so it cannot land in the shell history or in a
 * process listing. On a terminal it is asked interactively; piped input is
 * read ONCE, up front, and split into lines assigned to the prompts in order
 * (readline cannot ask twice after EOF — the second interface would hang
 * forever, see M-1): without --yes the order is username confirmation, new
 * password, repeat; with --yes it is new password, repeat.
 *
 * Exit code: 0 only when the password was actually reset. A cancelled
 * confirmation, differing entries, an unsuitable password, an unknown
 * account, incomplete piped input or Ctrl+C all end non-zero.
 *
 * Usage:
 *   node scripts/reset-password.js --username <name>       # asks to confirm
 *   node scripts/reset-password.js --username <name> --yes # no prompt (automation)
 *   printf '%s\n%s\n' "$PASS" "$PASS" | node scripts/reset-password.js --username <name> --yes
 */
import 'dotenv/config';
import { createInterface } from 'node:readline';
import { MongoClient } from 'mongodb';
import { buildMongoUri } from '../lib/mongoUri.js';
import { assignPipedAnswers, resetPasswordByUsername, splitPipedLines } from './lib/resetPasswordAccount.js';

const args = process.argv.slice(2);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const username = value('--username');
const skipPrompt = args.includes('--yes');

// Reads the whole piped input before anything is decided (see header).
async function readPipedStdin() {
    const chunks = [];
    for await (const chunk of process.stdin) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}

function askLine(question) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    return new Promise((resolve) => {
        rl.question(question, (answer) => {
            rl.close();
            resolve(answer);
        });
    });
}

// Reads a secret without echoing it. On a TTY the terminal's own echo is what
// would leak, so characters are taken in raw mode and only '*' is printed;
// piped input (automation) never reaches this — it was read up front.
function askSecret(question) {
    if (!process.stdin.isTTY) {
        return askLine(question);
    }
    return new Promise((resolve, reject) => {
        process.stdout.write(question);
        const chars = [];
        const wasRaw = process.stdin.isRaw;
        process.stdin.setRawMode(true);
        process.stdin.resume();
        const cleanup = () => {
            process.stdin.setRawMode(wasRaw);
            process.stdin.removeListener('data', onData);
            process.stdin.pause();
        };
        function onData(chunk) {
            for (const ch of String(chunk)) {
                if (ch === '\r' || ch === '\n') {
                    cleanup();
                    process.stdout.write('\n');
                    resolve(chars.join(''));
                    return;
                }
                if (ch === '\u0003') { // Ctrl+C — do not resolve with half a secret
                    cleanup();
                    process.stdout.write('\n');
                    reject(new Error('Cancelled'));
                    return;
                }
                if (ch === '\u007f' || ch === '\b') {
                    chars.pop();
                    continue;
                }
                chars.push(ch);
                process.stdout.write('*');
            }
        }
        process.stdin.on('data', onData);
    });
}

async function askConfirmation(name) {
    const answer = await askLine(`Type the username "${name}" to confirm the reset: `);
    return answer.trim().toLowerCase() === name;
}

async function main() {
    if (!username) {
        throw new Error('Provide --username <name> (see the header of this script).');
    }
    const name = username.trim().toLowerCase();

    let confirmed;
    let password;
    let repeated;
    if (process.stdin.isTTY) {
        confirmed = await askConfirmation(name);
        if (!confirmed) {
            console.log('Cancelled — nothing was changed.');
            process.exitCode = 1;
            return;
        }
        password = await askSecret('New password: ');
        if (!password) {
            throw new Error('The new password cannot be empty.');
        }
        repeated = await askSecret('Repeat new password: ');
    } else {
        // Piped input: one read, lines assigned to the prompts in order.
        const { answers, missing } = assignPipedAnswers(splitPipedLines(await readPipedStdin()), { skipConfirm: skipPrompt });
        if (missing) {
            console.log('Input incomplete — nothing was changed.');
            process.exitCode = 1;
            return;
        }
        confirmed = skipPrompt || answers.confirm.trim().toLowerCase() === name;
        if (!confirmed) {
            console.log('Cancelled — nothing was changed.');
            process.exitCode = 1;
            return;
        }
        password = answers.password;
        if (!password) {
            throw new Error('The new password cannot be empty.');
        }
        repeated = answers.repeat;
    }

    if (repeated !== password) {
        console.log('The two entries differ — nothing was changed.');
        process.exitCode = 1;
        return;
    }

    const client = new MongoClient(buildMongoUri());
    await client.connect();
    const db = client.db();
    try {
        const result = await resetPasswordByUsername({
            users: db.collection('users'),
            sessions: db.collection('sessions'),
            auditLogs: db.collection('audit_logs'),
        }, username, password);
        if (!result.ok) {
            console.log(result.reason === 'not_found'
                ? `No account named "${result.username}".`
                : result.message || 'The password does not meet the requirements — nothing was changed.');
            process.exitCode = 1;
            return;
        }
        // The password itself is printed nowhere — only what happened.
        console.log(`Password reset for "${result.username}" `
            + `(${result.sessionsDestroyed} session(s) ended). Sign in with the new password; `
            + 'a two-factor enrolment, if the account had one, is untouched.');
    } finally {
        await client.close();
    }
}

main().catch((error) => {
    console.error(`reset failed: ${error.message}`);
    process.exitCode = 1;
});
