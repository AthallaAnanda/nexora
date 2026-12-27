# Demo banner

The reference is [Accordee Dashboard](https://demo.accordee.app/home), measured in Chromium at 1280 × 800. The installed screenshot at 390 px shows the same 36 px strip across the phone.

The shell uses a 36 px high strip with 48 px reserved at each end, centered white Inter text at 13 px, and an icon with a 16 px box. The dismiss control sits 12 px from the inline end, occupies a 24 px square with a 6 px radius, and has a translucent white background. Its narrower icon stays inside the target. The visible Nexora label is “You’re exploring Nexora with simulated workspace data.” Allow it to truncate on small screens and expose its full text to assistive technology.

The banner uses the original authorized mesh image at /accordee/banner.jpg. Its measured fallback is #b77fe8, image size is 125% × 100%, and background animation travels horizontally from 0% to 100% at y=50%, alternating on a 14s ease-in-out cycle. Disable that animation for reduced motion. Dismissal is click- or keyboard-driven and removes the whole strip without changing the current route or filters.
