# Kaleidoscope

[Open the kaleidoscope](https://davidfreeborn.github.io/kaleidoscope/) · [Interactive tools and visualisations](https://www.davidpeterwallisfreeborn.com/fun/)

![A ring of peacock feather eyespots around a six-pointed star](preview.jpg)

Drag the outline over a photograph to choose the patch inside the mirrors. Try a detail that crosses an edge, then switch on **Mirror edges** to see where it meets its reflection. The arrow keys move the patch when either image has focus. Hold Shift for a larger step.

Three mirrors form a triangle with angles of 60°, 60°, 60° or 45°, 45°, 90° or 30°, 60°, 90°. Four mirrors form a square or a rectangle. In all five cases, neighbouring reflections meet along an entire edge.

**Play** follows one of six paths. **Shuffle** changes the framing and prism. **Reset** returns to the starting view for the current image. Open, drop or paste a browser-readable image to use your own. The browser processes the file locally.

## Running locally

Serve this directory over HTTP, for example with `python3 -m http.server 8080`, then open [localhost:8080](http://localhost:8080/). No build step or external image service is needed. Run `node --test tests.mjs` with Node 22.12 or newer to check the geometry, motion and image records.

The renderer maps the same texture onto each reflected polygon. It uses WebGL 2 when available and Canvas 2D otherwise. The display assumes perfect mirrors. It omits perspective, loss of brightness and the finite field of view of a physical tube.

## Images

[Credits and licences](CREDITS.md) lists all the original photographs and telescope and satellite images. The opening image uses Wilfredo Rodríguez’s CC0 photograph of peacock feathers. Each gallery export carries the source, creator, terms and changes in its PNG description. If you publish an adaptation of a CC BY photograph, include its credit with the image, especially where a site strips metadata.

The bundled typeface is [EB Garamond](EB-GARAMOND-OFL.txt).
