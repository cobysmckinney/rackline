# Rackline

A WordPress shortcode that matches a workload to a server plan and produces a shareable cost estimate. The [interactive demo](https://cobysmckinney.github.io/rackline/) and plugin use the same component and pricing engine.

**[Try the plan finder](https://cobysmckinney.github.io/rackline/) · [Download the WordPress ZIP](https://github.com/cobysmckinney/rackline/archive/refs/heads/main.zip)**

![Rackline plan finder showing Core as the best match for 2 vCPU, 4 GB of RAM and 80 GB of storage in Virginia](screenshot.png)

## Try a quote

Start with **Web app**, choose **Frankfurt, DE**, then switch to **Annual**. The Core plan has a $16 monthly base price and a $4 regional charge. With a 20% discount the annual invoice is **$192 upfront**, equivalent to **$16 per month**. Select Plus to price an upgrade while keeping Core marked as the least expensive fit.

Enter 321 GB of storage. The sample catalog tops out at 320 GB, so the estimate disappears and the finder explains which limit was exceeded. Reset the requirements to resume. Copy or download a plain-text breakdown that includes the requested capacity, selected resources, regional fee, discount, amount due and renewal.

## Install in WordPress

Use WordPress 6.5 or later, PHP 7.4 or later, and a current browser with JavaScript enabled.

1. [Download the repository as a ZIP](https://github.com/cobysmckinney/rackline/archive/refs/heads/main.zip). Keep it zipped.
2. In WordPress, go to **Plugins → Add Plugin → Upload Plugin**. Choose the ZIP, install it and activate Rackline.
3. Add a **Shortcode** block to a page and enter `[rackline]`. In Elementor, use the [Shortcode widget](https://elementor.com/help/shortcode-widget/). Check the published page or public preview.
4. Choose a wide content area for side-by-side comparison. The layout also adapts to narrower theme columns.

This shortcode opens with an online store in Oregon and annual billing.

```text
[rackline workload="store" region="oregon" billing="annual"]
```

| Attribute | Default | Included options |
| --- | --- | --- |
| `workload` | `web` | `site`, `web`, `store`, `database` |
| `region` | `virginia` | `virginia`, `oregon`, `frankfurt`, `singapore` |
| `billing` | `monthly` | `monthly`, `annual` |

Unknown attribute values fall back to defaults. Each shortcode keeps its own controls, selected plan and reset state. The plugin loads the frontend module only on pages that render the shortcode.

## Adapt the rates

The demo's [catalog](docs/catalog.json) contains **fictional USD rates**. Regions add a flat monthly fee to each plan. Prices use integer cents. The annual discount applies to twelve months of the combined price, rounded once to the nearest cent. The displayed monthly equivalent is rounded separately and can differ from one twelfth of the invoice by a fraction of a cent.

For WordPress, use the `rackline_catalog` filter in a small site-specific plugin to keep overrides separate from updates. This example changes Core to $19 per month.

```php
add_filter( 'rackline_catalog', function ( $catalog ) {
    foreach ( $catalog['plans'] as $index => $plan ) {
        if ( 'core' === $plan['id'] ) {
            $catalog['plans'][ $index ]['monthlyCents'] = 1900;
        }
    }
    $catalog['brand']  = 'Example Hosting';
    $catalog['notice'] = 'Estimates in USD before tax';
    return $catalog;
} );
```

The filter also receives the shortcode attributes as a second argument. Only include public data. Keep IDs unique per list, using lowercase letters, digits and hyphens. IDs must start with a letter, and `custom` is reserved. Resource quantities are positive integers. The limits and catalog checks live in [engine.js](docs/engine.js).

## Development and tests

No build or package installation is needed. Run the [test suite](tests/engine.test.js) from the project directory with Node 22 or later.

```sh
node --test tests/engine.test.js
```

For the standalone version, serve `docs/` over HTTP or HTTPS with any static host. Opening the HTML file directly can block ES modules and the catalog request. The GitHub Pages site uses the `main` branch and `/docs` folder. [picker.js](docs/picker.js) owns state and input handling. [view.js](docs/view.js) provides the markup and [picker.css](docs/picker.css) styles the component inside an open shadow root.

- 17 automated tests cover exact capacity boundaries, invalid input, bad catalogs, monthly and yearly receipts, rounding and 2,916 custom resource and region combinations.
- WordPress Playground checks covered WordPress 6.5.15 and 7.2 on PHP 8.3, including installing a ZIP, rendering two independent shortcodes and checking a page without a shortcode.
- In a [published Elementor 4.4.4 Shortcode widget](screenshots/elementor.png) on the disposable test site, switching the Online store preset from Singapore to Oregon changed the monthly total from $38 to $34. The editor canvas and Elementor Pro were outside this test.
- Chrome checks covered keyboard and touch selection, invalid values, no-fit recovery, export and clipboard fallback. Six automated axe scans found no violations in the tested states. Manual screen reader testing remains open.

## Scope and credits

This is an estimator. It does not provision servers, place orders, collect contact details or send quote data to a backend. The calculator runs in the browser and has no external runtime dependencies. Clipboard access can require HTTPS or permission, so a selectable text fallback is included. The interface is in English. Prices exclude taxes, bandwidth overages and optional services.

Built with OpenAI Codex assistance for implementation, design and testing. OpenAI Image Generation produced the server illustration. The source is available under [GPL-2.0-or-later](LICENSE). The self-hosted [Inter](https://github.com/rsms/inter) Latin variable font is distributed under the [SIL Open Font License](docs/INTER-OFL.txt).
