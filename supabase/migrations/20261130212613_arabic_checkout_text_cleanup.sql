-- Repair existing order timeline notes that were stored with broken encoding.
update public.order_status_events
set note = case status
  when 'new' then U&'\062a\0645\0020\062a\0633\062c\064a\0644\0020\0627\0644\0637\0644\0628\0020\0648\0627\062e\062a\064a\0627\0631\0020\0648\0633\064a\0644\0629\0020\0627\0644\062f\0641\0639\002e'
  when 'confirmed' then U&'\062a\0645\0020\0627\0639\062a\0645\0627\062f\0020\0627\0644\062f\0641\0639\0020\0648\062a\0623\0643\064a\062f\0020\0627\0644\0637\0644\0628\002e'
  else U&'\062a\0645\0020\062a\062d\062f\064a\062b\0020\062d\0627\0644\0629\0020\0627\0644\0637\0644\0628\002e'
end
where note is not null
  and (position(U&'\00c3' in note) > 0 or position(U&'\00d8' in note) > 0 or position(U&'\00d9' in note) > 0);
