import "server-only";
import type { MarketRequest, Proposal, ProposalView } from "@/lib/market/requests";
import { REQUEST_STATUS_LABELS, PROPOSAL_STATUS_LABELS, requestNumber } from "@/lib/market/requests";

/** تمثيل JSON لطلبات السوق والعروض في واجهة API v1 (بلا بيانات اتصال خاصة) */
export function requestJson(r: MarketRequest, extra: { serviceName?: string; serviceSlug?: string } = {}) {
  return {
    id: r.id,
    number: requestNumber(r.number),
    title: r.title,
    description: r.description,
    service: extra.serviceSlug ? { slug: extra.serviceSlug, name: extra.serviceName } : undefined,
    answers: r.answers,
    deliveryMode: r.deliveryMode,
    governorate: r.governorate,
    city: r.city,
    budget: { min: r.budgetMin, max: r.budgetMax, currency: "IQD" },
    desiredDate: r.desiredDate,
    status: r.status,
    statusLabel: REQUEST_STATUS_LABELS[r.status],
    proposalCount: r.proposalCount,
    acceptedProposalId: r.acceptedProposalId,
    publishedAt: r.publishedAt,
    createdAt: r.createdAt,
  };
}

export function proposalJson(p: Proposal | ProposalView) {
  return {
    id: p.id,
    requestId: p.requestId,
    provider: "provider" in p ? { type: p.provider.kind, name: p.provider.name, verified: p.provider.verified, completed: p.provider.completed, profileUrl: p.provider.href } : { type: p.providerType },
    price: p.price,
    currency: "IQD",
    durationDays: p.durationDays,
    startDate: p.startDate,
    deliveryDate: p.deliveryDate,
    description: p.description,
    deliverables: p.deliverables,
    deliveryFiles: p.deliveryFiles,
    revisionsIncluded: p.revisionsIncluded,
    exclusions: p.exclusions,
    paymentTerms: p.paymentTerms,
    notes: p.notes,
    status: p.status,
    statusLabel: PROPOSAL_STATUS_LABELS[p.status],
    version: p.version,
    clientNote: p.clientNote,
    updatedAt: p.updatedAt,
  };
}
