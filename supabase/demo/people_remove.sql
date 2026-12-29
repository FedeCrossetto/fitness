-- Borra las personas ficticias de people.sql con todo lo suyo: entrenamientos, comentarios, likes, seguimientos y avisos.
delete from auth.users where email like '%@demo.invalid';
