WITH initial_catalog (brand_name, brand_slug, model_names) AS (
  VALUES
    ('Audi', 'audi', ARRAY['A3', 'A4', 'A5', 'A6', 'Q3', 'Q5', 'Q7']),
    ('BMW', 'bmw', ARRAY['1 Series', '2 Series', '3 Series', '4 Series', '5 Series', '7 Series', 'X1', 'X3', 'X5', 'X6']),
    ('Chery', 'chery', ARRAY['Tiggo 4', 'Tiggo 7', 'Tiggo 8']),
    ('Chevrolet', 'chevrolet', ARRAY['Aveo', 'Captiva', 'Cruze', 'Lacetti', 'Niva']),
    ('Citroën', 'citroen', ARRAY['C3', 'C4', 'C5 Aircross', 'Berlingo']),
    ('Ford', 'ford', ARRAY['EcoSport', 'Fiesta', 'Focus', 'Kuga', 'Mondeo']),
    ('Geely', 'geely', ARRAY['Atlas', 'Coolray', 'Emgrand', 'Monjaro', 'Tugella']),
    ('Haval', 'haval', ARRAY['Dargo', 'F7', 'H5', 'H9', 'Jolion', 'M6']),
    ('Honda', 'honda', ARRAY['Accord', 'Civic', 'CR-V', 'Fit', 'Pilot']),
    ('Hyundai', 'hyundai', ARRAY['Creta', 'Elantra', 'Santa Fe', 'Solaris', 'Sonata', 'Tucson']),
    ('Kia', 'kia', ARRAY['Ceed', 'Cerato', 'K5', 'Rio', 'Seltos', 'Sorento', 'Sportage']),
    ('Lada', 'lada', ARRAY['Granta', 'Largus', 'Niva Legend', 'Niva Travel', 'Priora', 'Vesta', 'XRAY']),
    ('Lexus', 'lexus', ARRAY['ES', 'GS', 'IS', 'LX', 'NX', 'RX']),
    ('Mazda', 'mazda', ARRAY['3', '6', 'CX-30', 'CX-5', 'CX-9']),
    ('Mercedes-Benz', 'mercedes-benz', ARRAY['A-Class', 'C-Class', 'E-Class', 'S-Class', 'GLA', 'GLC', 'GLE', 'GLS']),
    ('Mitsubishi', 'mitsubishi', ARRAY['ASX', 'Eclipse Cross', 'Lancer', 'Outlander', 'Pajero', 'Pajero Sport']),
    ('Nissan', 'nissan', ARRAY['Almera', 'Juke', 'Murano', 'Note', 'Qashqai', 'Teana', 'X-Trail']),
    ('Peugeot', 'peugeot', ARRAY['208', '308', '408', '2008', '3008', '5008', 'Partner']),
    ('Renault', 'renault', ARRAY['Arkana', 'Duster', 'Kaptur', 'Logan', 'Megane', 'Sandero']),
    ('Škoda', 'skoda', ARRAY['Fabia', 'Karoq', 'Kodiaq', 'Octavia', 'Rapid', 'Superb']),
    ('Subaru', 'subaru', ARRAY['Forester', 'Impreza', 'Legacy', 'Outback', 'XV']),
    ('Suzuki', 'suzuki', ARRAY['Grand Vitara', 'Jimny', 'SX4', 'Vitara']),
    ('Toyota', 'toyota', ARRAY['Camry', 'Corolla', 'Fortuner', 'Highlander', 'Land Cruiser', 'Prius', 'RAV4', 'Yaris']),
    ('Volkswagen', 'volkswagen', ARRAY['Golf', 'Jetta', 'Passat', 'Polo', 'Taos', 'Tiguan', 'Touareg']),
    ('Volvo', 'volvo', ARRAY['S60', 'S90', 'V60', 'XC40', 'XC60', 'XC90']),
    ('ГАЗ', 'газ', ARRAY['Волга', 'ГАЗель', 'ГАЗель Next', 'Соболь']),
    ('Москвич', 'москвич', ARRAY['3', '3е', '6']),
    ('УАЗ', 'уаз', ARRAY['Патриот', 'Пикап', 'Хантер'])
), inserted_brands AS (
  INSERT INTO auto_brands (name, slug)
  SELECT brand_name, brand_slug FROM initial_catalog
  RETURNING id, slug
)
INSERT INTO auto_models (brand_id, name, slug)
SELECT inserted_brands.id, model_name, replace(lower(model_name), ' ', '-')
FROM initial_catalog
JOIN inserted_brands ON inserted_brands.slug = initial_catalog.brand_slug
CROSS JOIN LATERAL unnest(initial_catalog.model_names) AS model(model_name);
