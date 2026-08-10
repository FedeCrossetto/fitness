-- Los títulos por defecto llevaban el número objetivo incrustado ("2.5L de
-- Agua", "Caminar 10.000 pasos"), lo que quedaba desactualizado apenas el
-- coach cambiaba el valor. Se renombran a títulos genéricos; el progreso ya
-- se muestra aparte en la barra ("X / Y"). Solo se tocan filas con el texto
-- exacto viejo — nunca texto que un coach/alumno haya escrito a mano.

update public.goal_templates
   set title = 'Toma de agua'
 where goal_type = 'hydration' and title = '2.5L de Agua';
update public.goal_templates
   set title = 'Pasos diarios'
 where goal_type = 'steps' and title = 'Caminar 10.000 pasos';
update public.goal_templates
   set title = 'Registro de comidas'
 where goal_type = 'meals' and title = 'Registrar 3 comidas';

update public.goal_assignments
   set title = 'Toma de agua'
 where goal_type = 'hydration' and title = '2.5L de Agua';
update public.goal_assignments
   set title = 'Pasos diarios'
 where goal_type = 'steps' and title = 'Caminar 10.000 pasos';
update public.goal_assignments
   set title = 'Registro de comidas'
 where goal_type = 'meals' and title = 'Registrar 3 comidas';

update public.daily_goals
   set text = 'Toma de agua'
 where goal_type = 'hydration' and text = '2.5L de Agua';
update public.daily_goals
   set text = 'Pasos diarios'
 where goal_type = 'steps' and text = 'Caminar 10.000 pasos';
update public.daily_goals
   set text = 'Registro de comidas'
 where goal_type = 'meals' and text = 'Registrar 3 comidas';
