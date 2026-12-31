import os
import zlib
import struct
import math

def create_png(width, height, get_pixel):
    raw_data = bytearray()
    for y in range(height):
        raw_data.append(0)  # Filter byte None
        for x in range(width):
            r, g, b, a = get_pixel(x, y, width, height)
            raw_data.extend([r, g, b, a])
            
    compressed = zlib.compress(bytes(raw_data), 9)
    
    png = bytearray(b'\x89PNG\r\n\x1a\n')
    
    # IHDR
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    png.extend(struct.pack('>I', len(ihdr_data)))
    png.extend(b'IHDR')
    png.extend(ihdr_data)
    png.extend(struct.pack('>I', zlib.crc32(b'IHDR' + ihdr_data) & 0xffffffff))
    
    # IDAT
    png.extend(struct.pack('>I', len(compressed)))
    png.extend(b'IDAT')
    png.extend(compressed)
    png.extend(struct.pack('>I', zlib.crc32(b'IDAT' + compressed) & 0xffffffff))
    
    # IEND
    png.extend(struct.pack('>I', 0))
    png.extend(b'IEND')
    png.extend(struct.pack('>I', zlib.crc32(b'IEND') & 0xffffffff))
    
    return bytes(png)

def mindo_pixel(x, y, w, h, is_maskable=False):
    # Normalize coordinates to -1.0 to 1.0
    scale = 0.70 if is_maskable else 0.85
    nx = ((x / (w - 1)) * 2 - 1) / scale
    ny = ((y / (h - 1)) * 2 - 1) / scale
    
    # Background: deep slate-950 (#020617) to dark sky-950 (#082f49)
    t = (y / h)
    bg_r = int(2 + t * 4)
    bg_g = int(6 + t * 20)
    bg_b = int(23 + t * 40)
    
    dist_center = math.sqrt(nx * nx + ny * ny)
    
    # Soft radial glow behind logo
    glow = max(0.0, 1.0 - dist_center * 0.9)
    glow_r = int(bg_r + glow * 30)
    glow_g = int(bg_g + glow * 100)
    glow_b = int(bg_b + glow * 140)
    
    # Outer harmonic ring (r ~ 0.85)
    ring_dist = abs(dist_center - 0.82)
    ring_intensity = max(0.0, 1.0 - ring_dist / 0.04)
    
    # Central M-O heart-synapse loop
    # Left vertical leg
    d_m1 = math.sqrt(max(0, abs(nx + 0.50) - 0.04)**2 + max(0, abs(ny + 0.05) - 0.35)**2)
    # Right vertical leg
    d_m2 = math.sqrt(max(0, abs(nx - 0.50) - 0.04)**2 + max(0, abs(ny + 0.05) - 0.35)**2)
    # Center V / bridge
    d_center = math.sqrt(nx * nx + (ny - 0.15) * (ny - 0.15))
    # Connected loop circle at (0.05, 0.05) r = 0.28
    d_loop = abs(math.sqrt((nx - 0.05)**2 + (ny - 0.05)**2) - 0.26)
    
    min_glyph_dist = min(d_m1, d_m2, d_loop, max(0.0, d_center - 0.1))
    glyph_intensity = max(0.0, 1.0 - min_glyph_dist / 0.07)
    
    # Core synapse light dot at center of O
    d_core = math.sqrt((nx - 0.05)**2 + (ny - 0.05)**2)
    core_intensity = max(0.0, 1.0 - d_core / 0.09)
    
    # Blend colors
    # Cyan: #22d3ee (34, 211, 238), Turquoise: #14b8a6 (20, 184, 166), Blue: #0284c7 (2, 132, 199)
    logo_r = int(34 + (nx + 1) * 30)
    logo_g = int(211 - (ny + 1) * 20)
    logo_b = int(238 - (nx + 1) * 25)
    
    r = glow_r
    g = glow_g
    b = glow_b
    
    if ring_intensity > 0:
        r = int(r * (1 - ring_intensity * 0.4) + 34 * ring_intensity * 0.4)
        g = int(g * (1 - ring_intensity * 0.4) + 211 * ring_intensity * 0.4)
        b = int(b * (1 - ring_intensity * 0.4) + 238 * ring_intensity * 0.4)
        
    if glyph_intensity > 0:
        r = int(r * (1 - glyph_intensity) + logo_r * glyph_intensity)
        g = int(g * (1 - glyph_intensity) + logo_g * glyph_intensity)
        b = int(b * (1 - glyph_intensity) + logo_b * glyph_intensity)
        
    if core_intensity > 0:
        r = int(r * (1 - core_intensity) + 255 * core_intensity)
        g = int(g * (1 - core_intensity) + 255 * core_intensity)
        b = int(b * (1 - core_intensity) + 255 * core_intensity)
        
    return min(255, max(0, r)), min(255, max(0, g)), min(255, max(0, b)), 255

def main():
    os.makedirs('public', exist_ok=True)
    
    # 1. Generate 192x192
    png_192 = create_png(192, 192, lambda x, y, w, h: mindo_pixel(x, y, w, h, False))
    with open('public/pwa-192x192.png', 'wb') as f:
        f.write(png_192)
    print("Generated public/pwa-192x192.png")
    
    # 2. Generate 512x512
    png_512 = create_png(512, 512, lambda x, y, w, h: mindo_pixel(x, y, w, h, False))
    with open('public/pwa-512x512.png', 'wb') as f:
        f.write(png_512)
    print("Generated public/pwa-512x512.png")
    
    # 3. Generate maskable 512x512 with safe zone
    png_maskable = create_png(512, 512, lambda x, y, w, h: mindo_pixel(x, y, w, h, True))
    with open('public/pwa-maskable-512x512.png', 'wb') as f:
        f.write(png_maskable)
    print("Generated public/pwa-maskable-512x512.png")
    
    # 4. Generate apple-touch-icon 180x180
    png_apple = create_png(180, 180, lambda x, y, w, h: mindo_pixel(x, y, w, h, False))
    with open('public/apple-touch-icon.png', 'wb') as f:
        f.write(png_apple)
    with open('public/favicon.ico', 'wb') as f:
        f.write(png_apple)
    print("Generated public/apple-touch-icon.png and favicon.ico")

if __name__ == '__main__':
    main()
