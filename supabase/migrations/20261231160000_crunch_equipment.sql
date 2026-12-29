-- El abdominal crunch en el piso figuraba como ejercicio de polea.
update public.exercises set equipment = '{}' where name = 'Crunch' and equipment = '{cable}';
