# Kaleidoscope

[Open the kaleidoscope](https://davidfreeborn.github.io/kaleidoscope/) · [Interactive tools and visualisations](https://www.davidpeterwallisfreeborn.com/fun/)

![A green star surrounded by violet, gold and blue reflections of vitamin C crystals](preview.jpg)

Photograph by Brandon Antonio Segura Torres and Priscilla Vieto Bonilla. The preview crops, rotates and reflects their [vitamin C crystals](https://commons.wikimedia.org/wiki/File:Cristales_de_Vitamina_C_%286%29.jpg) and shares the [CC BY-SA 4.0 licence](https://creativecommons.org/licenses/by-sa/4.0/).

Drag the outline over a photograph to choose the patch inside the mirrors. Try a detail that crosses an edge, then switch on **Mirror edges** to see where it meets its reflection. The arrow keys move the patch when either image has focus. Hold Shift for a larger step.

Three mirrors form a triangle with angles of 60°, 60°, 60° or 45°, 45°, 90° or 30°, 60°, 90°. Four mirrors form a square or a rectangle. In all five cases, neighbouring reflections meet along an entire edge.

**Play** follows one of six paths. **Shuffle** changes the framing and prism. **Reset** returns to the starting view for the current image. Open, drop or paste a browser-readable image to use your own. The browser processes the file locally.

## Running locally

Serve this directory over HTTP, for example with `python3 -m http.server 8080`, then open [localhost:8080](http://localhost:8080/). No build step or external image service is needed. Run `node --test tests.mjs` with Node 22.12 or newer to check the geometry, motion and image records.

The renderer maps the same texture onto each reflected polygon. It uses WebGL 2 when available and Canvas 2D otherwise. The display assumes perfect mirrors. It omits perspective, loss of brightness and the finite field of view of a physical tube.

## Images

[Credits and licences](CREDITS.md) lists all 15 photographs. PNG exports include the original title, photographer, source, changes and licence. Keep the credit with the image when sharing a CC BY or CC BY-SA pattern. Share adaptations of CC BY-SA photographs under the same licence.

The bundled typeface is [EB Garamond](EB-GARAMOND-OFL.txt).
