-- ============================================================
-- 0016_avg_unit_cost.sql — المتوسط يُحسب على الجرام لا على العبوة
--
-- كان العرض يحسب avg(package_price): يجمع أسعار عبواتٍ مختلفة
-- الأحجام ويقسمها على عددها. فبيكانٌ اشتُري صندوقاً 13.6 كجم بـ978
-- وكيساً 1 كجم بـ80 وكيساً 5 كجم بـ350 طلع متوسطه «469.33» — رقمٌ
-- لا يصف شيئاً: لا سعر عبوةٍ اشتُريت، ولا تكلفة جرام.
--
-- والصواب أن يُقسم ما دُفع على ما استُلم: مجموع الأسعار على مجموع
-- الأحجام. 1408 ÷ 19600 = 0.0718 ر.س للجرام — وهذا ما يُقارن بسعر
-- اليوم ويُبنى عليه قرار الشراء.
--
-- avg_price بقي باسمه ومعناه تغيّر، فسُمّي avg_unit_cost صراحةً
-- لئلا يُقرأ ريالاتِ عبوةٍ وهو ريالاتُ جرام.
-- ============================================================

drop view if exists sc_ingredient_latest;

create view sc_ingredient_latest as
select
  i.id,
  latest.package_price as last_price,
  latest.package_size  as last_package_size,
  latest.unit_cost     as last_unit_cost,
  latest.purchase_date as last_purchase_date,
  agg.avg_unit_cost,
  agg.price_count
from sc_ingredients i
left join lateral (
  select p.package_price, p.package_size, p.unit_cost, p.purchase_date
  from sc_ingredient_prices p
  where p.ingredient_id = i.id
  order by p.purchase_date desc, p.created_at desc
  limit 1
) latest on true
left join lateral (
  select
    (sum(p.package_price) / nullif(sum(p.package_size), 0))::numeric(14,6) as avg_unit_cost,
    count(*) as price_count
  from sc_ingredient_prices p
  where p.ingredient_id = i.id
) agg on true;

comment on view sc_ingredient_latest is
  'آخر سعر ومتوسط تكلفة الوحدة لكل مكوّن. avg_unit_cost = ما دُفع ÷ ما استُلم، بالوحدة الأساس.';
