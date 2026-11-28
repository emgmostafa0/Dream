# Route audit

Routes implemented or aliased are listed in `SYSTEM_AUDIT.md`. The production build recognizes all concrete route modules. Dynamic details are served through `[id]` or the admin catch-all route. Unknown product/category IDs call `notFound()`; admin unknown section names return 404. With Next 16 Cache Components, request-time redirects and data reads may be streamed after a 200 shell; smoke tests confirmed the login redirect marker in protected route responses.

The audit does not claim every ERP workflow is complete. Informational policy/content pages are static by design. Pages whose backing tables do not exist report that state. All other route and feature gaps remain listed in `FEATURES_STATUS.md`.
