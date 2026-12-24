SELECT setseed(0.42);
INSERT INTO users VALUES (1, 'demo@example.com', 'password123');
INSERT INTO quakes SELECT 'us' || g, round((random()*7)::numeric, 1), 'Place ' || g, now() - (g || ' minutes')::interval, (random()*180-90), (random()*360-180) FROM generate_series(1, 10000) g;
INSERT INTO watch_areas (user_id, name, lat, lon, radius_km, min_magnitude) SELECT 1, 'Area ' || g, (random()*180-90), (random()*360-180), 100, 4 FROM generate_series(1, 20) g;
