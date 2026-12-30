# Data

- `face.bin`: the portrait as dots. Four 16-bit numbers for each: x, y and depth in fortieths of
  a pixel of the 800 pixel photo (x and y from its middle), and how black it is (0 to 32000).
  The dots stand in rows laid over a depth map of the photo (Depth Anything V2 Small), 4.773
  pixels apart along the surface.
- `land.png`: where there is land. `mark.png`: the Repit mark.
