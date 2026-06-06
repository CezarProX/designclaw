# Typography Guide - DesignClaw

## Core Principle
Use `text-sm font-medium tracking-tight` as the **base**, but adjust **font-weight contextually** based on content hierarchy and visual importance.

---

## Font-Weight Strategy

### `font-semibold` (600)
**Use for:** Main page headings, major section titles
- Page titles (e.g., "Extraction History")
- Hero headline (e.g., "Design taste, extracted.")
- Important modal titles

```tsx
<h1 className="text-2xl font-semibold tracking-tight">Design taste, extracted.</h1>
<h2 className="text-lg font-semibold tracking-tight">Extraction History</h2>
```

---

### `font-medium` (500)
**Use for:** Card titles, labels, important metadata, subheadings
- Domain names in extraction cards
- Feature labels
- Badge text
- Input labels
- Important status indicators

```tsx
<p className="text-sm font-medium tracking-tight text-gray-900">{domain}</p>
<span className="text-xs font-medium tracking-tight">{model}</span>
<label className="text-sm font-medium tracking-tight">Model:</label>
```

---

### `font-normal` (400)
**Use for:** Body text, descriptions, secondary metadata, URLs
- Descriptions and helper text
- URLs in cards
- Secondary metadata (dates, etc.)
- Form inputs
- Body paragraphs

```tsx
<p className="text-sm font-normal tracking-tight text-gray-700">{description}</p>
<p className="text-xs font-normal tracking-tight text-gray-600">{url}</p>
<p className="text-xs font-normal tracking-tight text-gray-500">{date}</p>
```

---

## Text Size + Weight Combinations

| Use Case | Size | Weight | Example |
|----------|------|--------|---------|
| Page Title | `text-2xl` | `semibold` | "Extraction History" |
| Section Title | `text-lg` | `semibold` | "Recent extractions" |
| Card Title | `text-sm` | `medium` | Domain name |
| Label | `text-xs` | `medium` | "Model:" |
| Body Text | `text-sm` | `normal` | Descriptions |
| Secondary Text | `text-xs` | `normal` | Dates, URLs |
| Caption | `text-[10px]` | `normal` | Tiny metadata |

---

## Always Add `tracking-tight`
Every text element should include `tracking-tight` for consistency:

```tsx
// ❌ WRONG
<p className="text-sm font-medium">Domain</p>

// ✅ CORRECT
<p className="text-sm font-medium tracking-tight">Domain</p>
```

---

## Color + Weight Guidelines

Use lighter weights with secondary text colors:

```tsx
// Primary content (gray-900) → medium weight
<p className="text-sm font-medium tracking-tight text-gray-900">Important</p>

// Secondary content (gray-700) → normal weight
<p className="text-sm font-normal tracking-tight text-gray-700">Description</p>

// Tertiary content (gray-600/500) → normal weight
<p className="text-xs font-normal tracking-tight text-gray-600">Metadata</p>
```

---

## Status Badges & Labels

Status badges get custom styling based on state:

```tsx
const getStatusStyles = (status: string) => {
  switch (status) {
    case 'done':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'error':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'generating':
      return 'bg-blue-50 text-blue-700 border-blue-200';
  }
};

<span className={`text-xs font-medium tracking-tight ${getStatusStyles(status)}`}>
  {status}
</span>
```

---

## Minimalist Design Principles

1. **Reduce visual noise**: Use white space instead of borders/dividers
2. **Consistent spacing**: Use uniform padding/gaps
3. **Subtle interactions**: Hover effects should be understated (opacity, scale, shadow)
4. **Typography hierarchy**: Let font-weight and color do the work, not size
5. **Clean badges**: Use colored backgrounds instead of complex borders

---

## Components to Update

Apply `text-sm font-medium tracking-tight` + contextual weight adjustments to:

- [ ] InputPage headers and labels
- [ ] ExtractionCard ✅ (done)
- [ ] HistoryPage ✅ (done)
- [ ] RecentExtractions ✅ (done)
- [ ] ExtractPage
- [ ] HistoryDetailPage
- [ ] All input labels
- [ ] All button text
- [ ] All dialog/modal text
- [ ] All badges and status indicators

---

## Example: Complete Card Component

```tsx
// ✅ Minimalist card with proper typography
<div className="group relative overflow-hidden rounded-xl border border-gray-200 bg-white transition-all hover:shadow-sm">
  <button onClick={handleClick} className="block w-full">
    <div className="h-32 w-full overflow-hidden bg-gray-100">
      <img src={thumbnail} alt="domain" className="h-full w-full object-cover transition-transform group-hover:scale-105" />
    </div>
  </button>

  <div className="space-y-3 p-3">
    {/* Title section */}
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium tracking-tight text-gray-900">
          {domain}
        </p>
        <p className="truncate text-xs font-normal tracking-tight text-gray-600">
          {url}
        </p>
      </div>
      <span className="text-xs font-medium tracking-tight bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-2 py-1">
        done
      </span>
    </div>

    {/* Metadata section */}
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <span className="text-xs font-normal tracking-tight text-gray-600">sonnet</span>
        <span className="text-xs font-normal tracking-tight text-gray-500">4/9/2026</span>
      </div>
      {/* Actions hidden until hover */}
      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
        <ActionButtons />
      </div>
    </div>
  </div>
</div>
```

---

## Testing Typography Changes

When you update components:
1. Check that hierarchy is clear (headings > labels > body > metadata)
2. Verify font-weights match the guidelines above
3. Ensure all text has `tracking-tight`
4. Test on mobile (sizes should scale appropriately)
