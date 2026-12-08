# ADR 003: A component version is a type name

Status: accepted (Phase 0)

## Decision

OfferCard v1 is type `OfferCard`; v2 is type `OfferCardV2`. A node has no version field.

## Consequences

Capability negotiation compares type names only. A breaking prop change means a new type.
