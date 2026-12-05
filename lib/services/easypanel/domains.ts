import { db } from '@/lib/db';
import { EasypanelService } from './index';

/**
 * Keeps Easypanel's Traefik domain mappings in sync with our own verified
 * custom domains. Best-effort throughout — mirrors lib/custom-domains/ssl/webhook.ts's
 * "never throw, just warn" convention, so a misconfigured or unreachable
 * Easypanel instance never breaks a domain add/remove in our own DB.
 */

/**
 * Create (or leave alone, if it already exists) a Traefik mapping for a
 * verified custom domain. Call this once a domain has actually been
 * verified — an unverified domain isn't safe to route traffic to yet.
 */
export async function addDomainToEasypanel(domainId: string, host: string, forceHttps: boolean): Promise<void> {
    const easypanel = EasypanelService.fromEnv();
    if (!easypanel) return;

    try {
        await easypanel.createDomain(domainId, host, { https: forceHttps });
        console.log(`[easypanel] Added domain mapping for ${host}`);
    } catch (error) {
        console.warn(`[easypanel] Failed to add domain mapping for ${host}:`, error instanceof Error ? error.message : error);
    }
}

/**
 * Remove a domain's Traefik mapping. Safe to call even if it was never
 * created there (e.g. the domain was deleted before it got verified).
 */
export async function removeDomainFromEasypanel(domainId: string, host: string): Promise<void> {
    const easypanel = EasypanelService.fromEnv();
    if (!easypanel) return;

    try {
        await easypanel.deleteDomain(domainId);
        console.log(`[easypanel] Removed domain mapping for ${host}`);
    } catch (error) {
        console.warn(`[easypanel] Failed to remove domain mapping for ${host}:`, error instanceof Error ? error.message : error);
    }
}

/**
 * Startup reconciliation: create a Traefik mapping for any verified custom
 * domain that doesn't have one yet in Easypanel. Deliberately additive
 * only — never deletes anything from Easypanel, since domains it doesn't
 * recognize may belong to something else entirely on the same instance.
 */
export async function syncDomainsWithEasypanel(): Promise<void> {
    const easypanel = EasypanelService.fromEnv();
    if (!easypanel) return;

    try {
        const [verifiedDomains, existing] = await Promise.all([
            db.customDomain.findMany({
                where: { verified: true },
                select: { id: true, domain: true, forceHttps: true },
            }),
            easypanel.listDomains(),
        ]);

        const existingIds = new Set(existing.map(d => d.id));
        const missing = verifiedDomains.filter(d => !existingIds.has(d.id));

        if (missing.length === 0) {
            console.log(`[easypanel] Domain sync: ${verifiedDomains.length} verified domain(s), all already mapped`);
            return;
        }

        console.log(`[easypanel] Domain sync: creating ${missing.length} missing mapping(s)...`);
        for (const domain of missing) {
            await addDomainToEasypanel(domain.id, domain.domain, domain.forceHttps);
        }
    } catch (error) {
        console.warn('[easypanel] Domain sync failed:', error instanceof Error ? error.message : error);
    }
}
