# ShopIntel 1.1.0 verification

Verified on 6 December 2026 using Linux and headless Chromium.

- Backend: 37 tests passed, covering commerce workflows, permissions, analytics and regressions. The run emitted two dependency deprecation warnings, with no test failures.
- Frontend: production build passed.
- Browser workflows: 9 checks passed — sign-in return paths; synchronized search and filters; retry after a failed catalog request; missing-image fallback; dialog keyboard focus; product creation and specification validation; wishlist changes; cart/coupon/checkout/receipt/cancellation; and CSV report downloads.
- Route/layout review: 28 desktop and mobile views loaded without JavaScript errors or page-level horizontal overflow. This included all 14 administrator modules.
- Accessibility: automated WCAG 2 A/AA and 2.1 AA checks reported no violations on seven tested views: storefront, catalog, product detail, customer sign-in, dashboard, product dialog, and the dashboard in mobile dark mode. Automated checks do not replace a complete manual accessibility audit.
- Receipt: the HTML escaping and displayed-total test passed.
- Desktop backend: startup, protected shutdown, and database/secret persistence across restart passed with an isolated data folder.
- Windows launcher: cross-compiled successfully as a Windows x64 GUI executable. The native executable and WebView2 window have not been run on a Windows PC in this environment.
- Release archives: ZIP integrity checked during packaging. Python and its Windows dependencies are bundled in the Windows release; the source archive excludes local databases, uploads, exports, secrets and installed dependency folders.

All purchases, payments and seeded customer records used in testing were fictional. Tests used a disposable database; no saved user data was changed. These checks cover the named workflows and views, not every possible operating-system configuration or input.
