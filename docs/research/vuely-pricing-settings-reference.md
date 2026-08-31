# Vuely Pricing Settings：登录态逐项参考

**观察日期：** 2026-08-28  
**来源：** `vuely.app/settings?tab=pricing` 登录态 UI。数字是当前演示组织显示的默认值，是对标参考，不是市场报价建议，也不证明最终计算顺序。

## 1. 菜单

- Core：General、Labor Rates、Mounting。
- Sign Types：Channel Letters、Channel Shape、Cabinet Signs、Monument Signs、Applied Graphics、Dimensional Letters、Pylon Signs、Wayfinding & ADA、LED Reader Board / Digital Signs、Other Signs。
- Library：Custom Materials。

## 2. Core

### General

| 字段 | 默认值 | UI 语义 |
|---|---:|---|
| Currency format | USD - US Dollar ($) | 组织币种 |
| Material markup | 1.75x | 75% markup |
| Travel rate per mile | $2 | round-trip |
| Minimum job charge | $500 | 最低项目收费 |
| Rush multiplier | 1.5x | 加急倍数 |

### Labor Rates

| 类型 | 默认值 |
|---|---:|
| Production | $65/hr |
| Installation | $95/hr |
| Design | $75/hr |

### Mounting / Standoff

| 参数 | 默认值 |
|---|---:|
| Hardware base per standoff | $8 |
| Hardware per standoff inch | $4 |
| Install hours per standoff | 0.08 hr |
| Install hours per extra inch | 0.02 hr |

## 3. Channel Letters

定价基础：per vertical inch。

| 参数 | 默认值 |
|---|---:|
| Base price | $24/vertical inch |
| UI industry hint | $18–$30/in |
| Electrical | $500 |
| Raceway | $60/ft |

| Return depth | Material multiplier | Labor multiplier |
|---|---:|---:|
| 3 in | 0.88 | 0.88 |
| 5 in | 1.00 | 1.00 |

Custom baseline = 5 in；custom material per extra inch = 0.06；custom labor per extra inch = 0.06。

| Advanced component | Base/letter | Per vertical inch |
|---|---:|---:|
| Aluminum returns | $50 | $6 |
| Acrylic faces | $35 | $4 |
| Polycarbonate faces | $47.25 | $5.40 |

- LED：$4/module；10 modules/letter average。
- Production：0.5 hr/letter。
- Install base：4 hr；另加 0.25 hr/letter。

## 4. Channel Shape

定价基础：per square foot。

| 参数 | 默认值 |
|---|---:|
| Base | $75/sqft |
| UI industry hint | $60–$100/sqft |
| Electrical | $400 |
| Aluminum / custom-routed returns | $18/sqft |
| Acrylic | $10/sqft |
| LED | $6/sqft |
| Production | 0.25 hr/sqft |
| Install base | 3 hr |
| Install | 0.10 hr/sqft |

## 5. Cabinet Signs

| 参数 | 默认值 |
|---|---:|
| Base | $40/sqft |
| UI industry hint | $30–$50/sqft |
| Electrical | $400 |

| Depth | Material multiplier | Labor multiplier |
|---|---:|---:|
| 4 in | 0.90 | 0.90 |
| 5 in | 0.95 | 0.95 |
| 6 in | 1.00 | 1.00 |
| 8 in | 1.10 | 1.10 |
| 10 in | 1.20 | 1.20 |
| 12 in | 1.30 | 1.30 |

Custom baseline = 6 in；custom material per inch = 0.05；custom labor per inch = 0.05。Retainer baseline = 1 in；retainer add = $6/sqft/in。

| Component | 默认值 |
|---|---:|
| Aluminum | $15/sqft |
| Acrylic | $8/sqft |
| Polycarbonate | $10.80/sqft |
| Vinyl | $3/sqft |
| LED | $5/sqft |
| Production | 0.15 hr/sqft |
| Install base | 3 hr |
| Install | 0.10 hr/sqft |

## 6. Monument Signs

| 参数 | 默认值 |
|---|---:|
| Base | $275/sqft |
| UI industry hint | $150–$400/sqft |
| Foundation | $1,500 |
| Steel / per-lb estimate | $200 |
| Aluminum | $25/sqft |
| Concrete | $150/cubic ft |
| Masonry | $40/sqft |
| Lighting base | $800 |
| Production | 0.50 hr/sqft |
| Install base | 16 hr |
| Install | 0.20 hr/sqft |

`Steel $200` 的标签/单位在 UI 中可疑，实施时必须让业务用户确认。

## 7. Applied Graphics

| 参数 | 默认值 |
|---|---:|
| Base | $6/sqft |
| Install rate | $3/sqft |
| Cast vinyl | $3/sqft |
| Calendared vinyl | $1.50/sqft |
| Laminate | $1/sqft |
| Design | 0.05 hr/sqft |
| Printing | 0.02 hr/sqft |
| Install | 0.10 hr/sqft |

## 8. Dimensional Letters

按 material/letter 定价；基准为 12-inch letter，对其他尺寸 interpolation。

| Material | 12-inch base |
|---|---:|
| Acrylic | $40/letter |
| Aluminum | $60/letter |
| PVC | $32/letter |
| Stainless steel | $100/letter |

Installation：base stud mount $5/letter；with standoff $15/letter。Production 0.25 hr/letter；install 0.10 hr/letter。

## 9. Pylon Signs

| 参数 | 默认值 |
|---|---:|
| Base | $800/ft height |
| Foundation | $3,000 |
| Steel | $300/ft height |
| Cabinet | $50/sqft |
| Engineering stamp | $2,000 |
| Fabrication | 2 hr/ft |
| Install base | 24 hr |
| Install | 1 hr/ft |

## 10. Wayfinding & ADA

| 参数 | 默认值 |
|---|---:|
| Base | $45/sign |
| ADA add-on | $15/sign |
| Acrylic | $8/sign |
| Photopolymer | $12/sign |
| Aluminum | $15/sign |
| Design setup | 4 hr |
| Production | 0.15 hr/sign |
| Install | 0.08 hr/sign |

## 11. LED Reader Board / Digital

按 pixel pitch 的 $/sqft；display/cabinet/power supply 为 turnkey，controller/electrical/mount separate。

| Pitch | 默认 $/sqft |
|---|---:|
| 4 mm | $3,200 |
| 6 mm | $1,850 |
| 8 mm | $1,200 |
| 9 mm | $950 |
| 10 mm | $850 |
| 16 mm | $500 |
| 20 mm | $400 |

```text
custom_rate = baseline_rate × (1 + multiplier × (baseline_mm − pitch_mm))
baseline_mm = 9
baseline_rate = 950
multiplier = 0.10 per mm delta
```

其他默认：double-sided 1.85x；legacy fallback $950；full RGB 1x；mono 0.55x；controller/software $1,200；electrical $1,500；mounting hardware $600；production 0.15 hr/sqft；install base 12 hr；install 0.50 hr/sqft；programming 4 hr。

## 12. Other Signs

| 参数 | 默认值 |
|---|---:|
| Base | $35/sqft |
| Substrate | $10/sqft |
| Finishing | $5/sqft |
| Production | 0.20 hr/sqft |
| Install base | 4 hr |
| Install | 0.15 hr/sqft |

## 13. Custom Materials

Library 分类：Face、Return、Backing、Frame、Lighting、Finish；每类有 Add 文本框。当前组织无自定义条目。

```text
Material {
  organization_id, category, code, name, supplier,
  unit, unit_cost, waste_factor, color_code, display_srgb,
  active, effective_from, effective_to, notes
}
```

## 14. 我们的可复制 calculation trace

UI 未公开最终源码公式。实现时至少保存：

```text
pricing_book_version_id
sign_spec_version_id
input quantities + units
selected rules + modifiers
each intermediate amount
rounding policy + rounded values
override before/after/reason/actor/time
client-visible flag
calculated_at
```

建议计算骨架：

```text
component_cost = base + Σ(quantity × unit_rate × modifier)
labor_cost = Σ(hours × organization_labor_rate)
travel = round_trip_miles × travel_rate_per_mile
sell_before_adjustments = material_sell + labor_sell + equipment + travel + external
rush_adjusted = rush ? sell_before_adjustments × rush_multiplier : sell_before_adjustments
quoted_total = max(minimum_job_charge, rush_adjusted + tax - discount)
```

以下顺序不能假装来自 Vuely：material markup 作用范围、minimum/rush/tax 先后、base 与 advanced components 是叠加还是 fallback、逐行或总额 rounding、labor rate 是 cost 还是 sell。我们的系统应把它们做成显式 `PricingPolicy` 并用 golden fixtures 锁定。
