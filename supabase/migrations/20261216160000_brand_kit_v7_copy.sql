-- =============================================================================
-- Migration: 20261216160000_brand_kit_v7_copy.sql
-- Purpose:
--   Upgrade seeded v5/v6 `public.app_settings` ('brand') copy to Brand Kit v7.0
--   whenever each field still holds its previous default (or is null/empty).
-- =============================================================================

insert into public.app_settings (key, value)
values (
  'brand',
  jsonb_build_object(
    'subtitleAr', 'دِراية: من الحفظ إلى الإجابة المنهجية.',
    'heroEyebrowAr', 'بإشراف أستاذ في العلوم الإسلامية · بكالوريا الجزائر',
    'promiseLeadAr', 'تعلّم كيف تُجيب،',
    'promiseHighlightAr', 'لا ماذا تحفظ فقط.',
    'methodTaglineAr', 'افهم. احفظ. تدرب. أجب بمنهجية.',
    'footerNoteAr', 'دِراية — دروس العلوم الإسلامية لبكالوريا الجزائر بإشراف ومراجعة أستاذ مختص. ليست جهة رسمية ولا تضمن علامة معينة.'
  )
)
on conflict (key) do update
set value = jsonb_build_object(
  'subtitleAr',
    case
      when coalesce(public.app_settings.value ->> 'subtitleAr', '') in ('', 'العلوم الإسلامية · بكالوريا الجزائر')
      then 'دِراية: من الحفظ إلى الإجابة المنهجية.'
      else public.app_settings.value ->> 'subtitleAr'
    end,
  'heroEyebrowAr',
    case
      when coalesce(public.app_settings.value ->> 'heroEyebrowAr', '') in ('', 'العلوم الإسلامية · بكالوريا الجزائر')
      then 'بإشراف أستاذ في العلوم الإسلامية · بكالوريا الجزائر'
      else public.app_settings.value ->> 'heroEyebrowAr'
    end,
  'promiseLeadAr',
    case
      when coalesce(public.app_settings.value ->> 'promiseLeadAr', '') in ('', 'افهمها.')
      then 'تعلّم كيف تُجيب،'
      else public.app_settings.value ->> 'promiseLeadAr'
    end,
  'promiseHighlightAr',
    case
      when coalesce(public.app_settings.value ->> 'promiseHighlightAr', '') in ('', 'أجب بثقة.')
      then 'لا ماذا تحفظ فقط.'
      else public.app_settings.value ->> 'promiseHighlightAr'
    end,
  'methodTaglineAr',
    case
      when coalesce(public.app_settings.value ->> 'methodTaglineAr', '') in ('', 'افهم. حلّل. طبّق.')
      then 'افهم. احفظ. تدرب. أجب بمنهجية.'
      else public.app_settings.value ->> 'methodTaglineAr'
    end,
  'footerNoteAr',
    case
      when coalesce(public.app_settings.value ->> 'footerNoteAr', '') in (
        '',
        'دِراية — دروس العلوم الإسلامية لبكالوريا الجزائر. ليست جهة رسمية ولا تضمن علامة معينة.'
      )
      then 'دِراية — دروس العلوم الإسلامية لبكالوريا الجزائر بإشراف ومراجعة أستاذ مختص. ليست جهة رسمية ولا تضمن علامة معينة.'
      else public.app_settings.value ->> 'footerNoteAr'
    end
),
updated_at = now();
