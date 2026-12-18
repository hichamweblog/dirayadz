-- Correct the student-facing catalogue sequence without changing ministerial numbers.
-- There are 18 application units; app unit 13 covers ministerial unit 19.
-- Unit U17 (ministerial 21) precedes U16 (ministerial 22).
begin;

-- Move unique values out of the way before assigning the corrected numbering/slugs.
update public.units
set app_number = -app_number,
    slug = 'renumber-' || slug
where id in ('U01','U02','U03','U04','U05','U06','U07','U08','U09','U10','U11','U12','U14','U15','U16','U17','U18','U19');

update public.units
set app_number = case id
      when 'U01' then 1 when 'U02' then 2 when 'U03' then 3 when 'U04' then 4
      when 'U05' then 5 when 'U06' then 6 when 'U07' then 7 when 'U08' then 8
      when 'U09' then 9 when 'U10' then 10 when 'U11' then 11 when 'U12' then 12
      when 'U14' then 13 when 'U15' then 14 when 'U17' then 15 when 'U16' then 16
      when 'U18' then 17 when 'U19' then 18
    end,
    slug = case id
      when 'U01' then 'unit-01' when 'U02' then 'unit-02' when 'U03' then 'unit-03'
      when 'U04' then 'unit-04' when 'U05' then 'unit-05' when 'U06' then 'unit-06'
      when 'U07' then 'unit-07' when 'U08' then 'unit-08' when 'U09' then 'unit-09'
      when 'U10' then 'unit-10' when 'U11' then 'unit-11' when 'U12' then 'unit-12'
      when 'U14' then 'unit-13' when 'U15' then 'unit-14' when 'U17' then 'unit-15'
      when 'U16' then 'unit-16' when 'U18' then 'unit-17' when 'U19' then 'unit-18'
    end,
    position = case id
      when 'U01' then 1 when 'U02' then 2 when 'U03' then 3 when 'U04' then 4
      when 'U05' then 5 when 'U06' then 6 when 'U07' then 7 when 'U08' then 8
      when 'U09' then 9 when 'U10' then 10 when 'U11' then 11 when 'U12' then 12
      when 'U14' then 13 when 'U15' then 14 when 'U17' then 15 when 'U16' then 16
      when 'U18' then 17 when 'U19' then 18
    end,
    updated_at = now()
where id in ('U01','U02','U03','U04','U05','U06','U07','U08','U09','U10','U11','U12','U14','U15','U16','U17','U18','U19');

commit;
