# ShopIntel 1.1.0

## Interface

- Reworked the storefront with a simpler product feature, compact category navigation, calmer colors, clearer text and consistent spacing.
- Replaced repetitive slogans with direct labels and instructions throughout shopping, sign-in, account pages and administration.
- Simplified dashboard cards, tables, status badges and charts. Retained light and dark modes.
- Added a regular name/value editor for product specifications, with duplicate-name validation and preservation of unchanged values.
- Replaced raw JSON customer receipts with readable HTML receipts that can be printed or saved as PDF from a browser.

## Fixes

- Sign-in returns shoppers to the page they were trying to open; account forms reset when switching sign-in modes.
- Search, price and brand inputs stay in sync with the URL and cleared filters.
- Choosing a new address clears the previously selected address fields.
- Shared request handling cancels stale loads and provides clear connection errors and retry controls.
- Dialogs trap keyboard focus, restore focus on close and prevent background scrolling.
- Form labels explicitly identify their controls, including category selectors.
- Product photos have an accessible fallback when a file cannot load.
- Added chart labels, improved status contrast and distinguished error, information and success notifications.
- Added page titles and a recovery screen for rendering errors.

The Windows package remains a portable x64 application using the bundled Python runtime and Microsoft Edge WebView2. Existing data stays in `%LOCALAPPDATA%\ShopIntel`.
