# Frontend Design System

## Tokens (`src/styles.css`)
- **Surfaces & Borders**: `--bg-app`, `--bg-surface`, `--bg-subtle`, `--bg-hover`, `--border-subtle`, `--border-strong`
- **Text**: `--text-primary`, `--text-secondary`, `--text-muted`
- **Accent & Semantics**: `--accent` (indigo), `--accent-hover`, `--accent-soft`, `--accent-text`, `--success`, `--success-soft`, `--warning`, `--warning-soft`, `--danger`, `--danger-hover`, `--danger-soft`
- **Theme**: Light and dark mode via `.dark` on `<html>`, defaulting to `prefers-color-scheme`.
- **Typography**: `Inter`, base `16px`. Page title `28-32px` (`font-semibold`), section titles `18px`, body `15-16px`, captions `13px`.
- **Spacing & Radius**: `8px` spacing scale (`gap-2`, `gap-4`, `p-6`, `py-8`). Cards `12px` (`--radius-card`), controls `8px` (`--radius-control`), `1px` borders, soft shadows (`--shadow-sm`, `--shadow-md`).

## UI Primitives (`src/components/ui`)
- `Button`: Action button with `primary`, `secondary`, `danger`, `ghost` variants and `loading` spinner.
- `Card`: Surface container with `1px` border, `12px` radius, and subtle shadow.
- `Badge`: Pill label with `neutral`, `accent`, `success`, `warning`, and `danger` variants.
- `Input`: Labeled text input with error state and optional `rightElement` slot.
- `Slider`: Range slider with label, helper text, and live `Badge` value.
- `Modal`: Accessible dialog that closes on Escape, backdrop click, or close button.
- `Spinner`: Animated `Loader2` icon for inline loading states.
- `Skeleton`: Pulsing placeholder block used while content or detections load.
- `EmptyState`: Dashed container with icon, title, description, and optional action button.
- `Toast`: Fixed bottom-right notification banner for success and error feedback.
- `SegmentedControl`: Pill switcher for toggling between modes (e.g. Image / Video).

## Page Layout Pattern
- Centered container `max-w-[1200px]` with `px-4 sm:px-6 py-8 sm:py-10` and `space-y-8`.
- Header block: page `<h1>` (`28-32px`) + one-line subtitle (`--text-secondary`).
- Content uses 12-column responsive grids (`lg:grid-cols-12`) or `1/2/3/4`-column card grids.

## States
- **Loading**: `Skeleton` placeholders for cards/results plus `Spinner` on active buttons or polling status.
- **Empty**: `EmptyState` component with a Lucide icon, short explanation, and primary CTA when applicable.
- **Error**: Inline banner (`--danger-soft` background, `--danger` text/border, `AlertCircle` icon) or `Toast` for async actions; never `window.alert` or `window.confirm`.
