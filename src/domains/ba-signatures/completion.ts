import type {BaStatus} from '@/domains/ba-signatures/types';

/**
 * The BAs a module still needs before Kirim Data: the customer signs first, then the officer.
 * Every BA counts, except an isometric BA the server cannot make yet and nobody signed
 * (drawn in the web editor): the phone cannot sign it, so it does not hold the module back.
 */
export function baSignaturesLeft(statuses: BaStatus[]): { customer: BaStatus[], officer: BaStatus[] } {
    const required = statuses.filter((s) => s.signed || s.can_preview_and_sign || !s.ba_type.startsWith('iso_'));

    return {
        customer: required.filter((s) => !s.signed),
        officer: required.filter((s) => s.signed && s.is_officer_signable && !s.officer_signed),
    };
}
