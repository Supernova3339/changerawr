import {SignJWT, jwtVerify} from 'jose';
import {db} from '../db';
import {nanoid} from 'nanoid';
import {User} from '@prisma/client';

const skipCheck = process.env.BUILD_PHASE_SKIP_VALIDATION ||
    process.env.CI_BUILD_MODE ||
    process.env.DOCKER_BUILD === '1';

if (!skipCheck && !process.env.JWT_ACCESS_SECRET) {
    throw new Error('JWT_ACCESS_SECRET environment variable is required');
}

const ACCESS_SECRET = new TextEncoder().encode(process.env.JWT_ACCESS_SECRET);

export async function generateTokens(userId: string) {
    // Generate access token (short-lived - 15 minutes)
    const accessToken = await new SignJWT({userId})
        .setProtectedHeader({alg: 'HS256'})
        .setExpirationTime('15m')
        .setIssuedAt()
        .sign(ACCESS_SECRET);

    // Generate refresh token (long-lived - 7 days)
    const refreshToken = nanoid(64);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await db.refreshToken.create({
        data: {
            userId,
            token: refreshToken,
            expiresAt,
        },
    });

    return {
        accessToken,
        refreshToken
    };
}

export async function generateCLITokens(userId: string) {
    // Generate access token (30 days for CLI usage)
    const accessToken = await new SignJWT({userId, type: 'cli'})
        .setProtectedHeader({alg: 'HS256'})
        .setExpirationTime('30d')
        .setIssuedAt()
        .sign(ACCESS_SECRET);

    // Generate refresh token (90 days for CLI usage)
    const refreshToken = nanoid(64);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 90);

    await db.refreshToken.create({
        data: {
            userId,
            token: refreshToken,
            expiresAt,
        },
    });

    return {
        accessToken,
        refreshToken
    };
}

export async function verifyAccessToken(token: string) {
    try {
        const {payload} = await jwtVerify(token, ACCESS_SECRET);
        return payload.userId as string;
    } catch {
        return null;
    }
}

interface TokenResponse {
    accessToken: string;
    refreshToken: string;
    user: User;
}

export async function refreshAccessToken(currentRefreshToken: string): Promise<TokenResponse | null> {
    try {
        const existingToken = await db.refreshToken.findUnique({
            where: {
                token: currentRefreshToken
            },
            include: {
                user: true
            }
        });

        // Check if token exists and is valid
        if (!existingToken || existingToken.invalidated || existingToken.expiresAt < new Date()) {
            // Invalidate the token if it exists but is expired
            if (existingToken) {
                await db.refreshToken.update({
                    where: {id: existingToken.id},
                    data: {invalidated: true}
                });
            }
            return null;
        }

        const accessToken = await new SignJWT({userId: existingToken.user.id})
            .setProtectedHeader({alg: 'HS256'})
            .setExpirationTime('15m')
            .setIssuedAt()
            .sign(ACCESS_SECRET);

        const refreshToken = nanoid(64);
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7);

        await db.refreshToken.create({
            data: {
                userId: existingToken.user.id,
                token: refreshToken,
                expiresAt,
            },
        });

        // Invalidate the old refresh token
        await db.refreshToken.update({
            where: {id: existingToken.id},
            data: {invalidated: true}
        });

        return {
            accessToken,
            refreshToken,
            user: existingToken.user
        };
    } catch {
        return null;
    }
}

export async function refreshCLIAccessToken(currentRefreshToken: string): Promise<TokenResponse | null> {
    try {
        const existingToken = await db.refreshToken.findUnique({
            where: {
                token: currentRefreshToken
            },
            include: {
                user: true
            }
        });

        // Check if token exists and is valid
        if (!existingToken || existingToken.invalidated || existingToken.expiresAt < new Date()) {
            // Invalidate the token if it exists but is expired
            if (existingToken) {
                await db.refreshToken.update({
                    where: {id: existingToken.id},
                    data: {invalidated: true}
                });
            }
            return null;
        }

        // Generate new CLI access token (30 days)
        const accessToken = await new SignJWT({userId: existingToken.user.id, type: 'cli'})
            .setProtectedHeader({alg: 'HS256'})
            .setExpirationTime('30d')
            .setIssuedAt()
            .sign(ACCESS_SECRET);

        // Generate new refresh token (90 days)
        const refreshToken = nanoid(64);
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 90);

        await db.refreshToken.create({
            data: {
                userId: existingToken.user.id,
                token: refreshToken,
                expiresAt,
            },
        });

        // Invalidate the old refresh token
        await db.refreshToken.update({
            where: {id: existingToken.id},
            data: {invalidated: true}
        });

        return {
            accessToken,
            refreshToken,
            user: existingToken.user
        };
    } catch {
        return null;
    }
}
