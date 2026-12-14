# Photo studio

Turns the store's product photos into matching studio-style photos (cut out, colour-corrected,
sharpened, centred on the shop's warm backdrop with a soft shadow) and puts them on BigCommerce.

Needs Node 20+ and `admin/.dev.vars` with `DEV_ACCESS_TOKEN` (a store API key with Products access).
Keys are only read from that file and never printed.

```sh
cd tools/photo-studio
npm install

# 1. Make the photos (all visible products, or a list of product ids)
node studio.mjs ../../admin/.dev.vars out all
node studio.mjs ../../admin/.dev.vars out 148,149 --hang   # hanging car diffusers

# 2. Check them by eye: out/grid-1.jpg, grid-2.jpg, ...
node grid.mjs out
#    Move any photo you don't want out of the folder before step 3.

# 3. Put them on the store as each product's main image (old photos stay)
node upload.mjs ../../admin/.dev.vars out dry      # look only, changes nothing
node upload.mjs ../../admin/.dev.vars out upload
node upload.mjs ../../admin/.dev.vars out revert   # switch back

# 4. Optional: save the old main photos to disk, then remove them from the store
node remove-old.mjs ../../admin/.dev.vars out/backup.json old-main-photos
```

The camera angle can't be changed, and very small or tightly cropped originals stay that way.
Best results come from photos shot from slightly above (about 30°) on a plain light backdrop in soft daylight.

`studio.mjs` works from each product's current main photo. Run it only on products with a new,
unprocessed main photo (for example after the client uploads a reshoot); running it on a product
that already has a studio photo would process that photo a second time.
