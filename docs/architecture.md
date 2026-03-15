# Architecture Notes

## Purpose

This project is structured as a thin dashboard application over a reporting and recommendation pipeline for Google Ads.

## Runtime Responsibilities

### Express App

- serves static dashboard assets from `public/`
- exposes backend APIs under `/api`
- centralizes integration points for Ads API reads, exports, and recommendation generation

### Service Layer

- `googleAdsService`: source-of-truth for GAQL and Google Ads SDK calls
- `dashboardService`: assembles dashboard response payloads
- `recommendationService`: merges Google recommendations, rule-based alerts, and AI context
- `exportService`: provides read-only export formats for the UI

## Suggested Production Extensions

### Persistence

- PostgreSQL for app state and configuration
- BigQuery for high-volume reporting facts and historical trend analysis

### Scheduling

- daily sync for stable reporting
- intra-day sync for pacing and anomaly alerts
- backfill window of 7 days to handle attribution lag

### Recommendation Pipeline

- rule engine for deterministic checks
- Google Ads `RecommendationService` for native suggestions
- LLM layer for narrative summaries and prioritization

## Suggested GAQL Domains

- campaign summary metrics
- ad group and keyword diagnostics
- quality score components
- device and geography segments
- impression share and auction pressure metrics

## API Contract Philosophy

The frontend should consume normalized, dashboard-ready objects rather than raw Google Ads rows. That keeps Google Ads complexity in the backend and makes it easier to swap storage strategies later.
