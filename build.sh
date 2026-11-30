#!/bin/sh
# Assembles the single-file game page from src/
cd "$(dirname "$0")"
{
  printf '<title>Snowline Relay</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n'
  printf '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
  printf '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Stencil+Display:wght@700;800&family=Courier+Prime:wght@400;700&family=IBM+Plex+Sans:wght@400;500;600&family=Kalam:wght@400;700&display=swap">\n'
  echo '<style>'; cat src/style.css; echo '</style>'
  cat src/markup.html
  echo '<script>'; cat src/content.js src/engine-core.js src/engine-band.js src/engine-save.js src/engine-ui.js; echo '</script>'
} > snowline-relay.html
