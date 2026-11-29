-- ============================================================
-- 0014_purchase_item_price_sync.sql — سجل السعر يتبع بنده
--
-- المحفّز الأصلي يُنشئ سجل سعر عند إدراج بند شراء، ولا يفعل شيئاً
-- عند تعديله أو حذفه. وهذا كان كافياً ما دامت الفاتورة تُسجَّل
-- ولا تُعدَّل.
--
-- ومع إتاحة التعديل يظهر العطل: تصحيح سعر بندٍ يترك السجل القديم
-- ويضيف آخر، فيصير في تاريخ المكوّن سعران لعملية شراء واحدة.
-- الأحدث يفوز في حساب التكلفة، لكن القائمة تعرض شراءً لم يحدث —
-- وصاحب المتجر يقرأ تاريخه فلا يفهمه.
--
-- فالقاعدة الآن: **سجل السعر يحيا ويموت مع بنده**. يُحدَّث معه
-- ويُحذف معه، ما دام مصدره 'purchase'. والأسعار المُدخلة يدوياً
-- (source = 'manual') لا تُمسّ: لا بند لها أصلاً.
--
-- ولماذا في القاعدة لا في التطبيق: التطبيق يستطيع أن يزامن ما
-- يكتبه هو، ولا يستطيع أن يضمن ما يُكتب من غيره — من لوحة
-- Supabase أو من سكربت. والقاعدة تضمنهما معاً.
--
-- وأثرٌ مقصود: حذف فاتورة شراء يحذف أسعارها كذلك (الحذف يتسلسل
-- إلى البنود فيُطلق المحفّز). من يحذف فاتورةً أُدخلت خطأً لا
-- يريد لسعرها أن يبقى يحكم تكاليفه. وإن بقي المكوّن بلا سعر
-- ظهر «بلا سعر» في الوصفات — وهو الصدق لا الصمت.
-- ============================================================

create or replace function sc_price_sync_update() returns trigger
language plpgsql as $$
declare p_date date;
begin
  select purchased_on into p_date from sc_purchases where id = new.purchase_id;

  update sc_ingredient_prices
  set ingredient_id = new.ingredient_id,
      package_size  = new.package_size,
      package_price = new.package_price,
      purchase_date = coalesce(p_date, purchase_date)
  where purchase_item_id = new.id and source = 'purchase';

  return new;
end $$;

drop trigger if exists sc_purchase_items_price_update on sc_purchase_items;
create trigger sc_purchase_items_price_update
  after update on sc_purchase_items
  for each row execute function sc_price_sync_update();

create or replace function sc_price_sync_delete() returns trigger
language plpgsql as $$
begin
  delete from sc_ingredient_prices
  where purchase_item_id = old.id and source = 'purchase';
  return old;
end $$;

drop trigger if exists sc_purchase_items_price_delete on sc_purchase_items;
create trigger sc_purchase_items_price_delete
  before delete on sc_purchase_items
  for each row execute function sc_price_sync_delete();

-- تعديل تاريخ الفاتورة ينقل تواريخ أسعار بنودها معه
create or replace function sc_price_sync_purchase_date() returns trigger
language plpgsql as $$
begin
  if new.purchased_on is distinct from old.purchased_on then
    update sc_ingredient_prices p
    set purchase_date = new.purchased_on
    from sc_purchase_items pi
    where pi.purchase_id = new.id
      and p.purchase_item_id = pi.id
      and p.source = 'purchase';
  end if;
  return new;
end $$;

drop trigger if exists sc_purchases_price_date on sc_purchases;
create trigger sc_purchases_price_date
  after update on sc_purchases
  for each row execute function sc_price_sync_purchase_date();
