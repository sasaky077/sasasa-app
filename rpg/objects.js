// 自動生成: tools/build_objects.py  （数値は手で直してもOK）
// 座標はすべて「接地点(アンカー)」からの相対ワールドpx。blocks=通れない範囲 / parts=奥行きを分ける部分(base=その部分の接地y)
window.ZERAPHIA_OBJECT_TYPES = {
 "pillar": {
  "label": "折れた柱",
  "img": "images/obj_pillar.webp",
  "ox": -86,
  "oy": -237.7,
  "w": 178.9,
  "h": 252.8,
  "blocks": [
   [
    -50.4,
    -35,
    100.8,
    44.8
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   -1.4,
   53.2,
   9.8
  ]
 },
 "arch_column": {
  "label": "花のアーチと柱",
  "img": "images/obj_arch_column.webp",
  "ox": -108,
  "oy": -484.4,
  "w": 393.6,
  "h": 603.6,
  "blocks": [
   [
    -92,
    -46,
    200,
    96
   ],
   [
    108,
    2,
    92,
    52
   ],
   [
    32,
    42,
    132,
    60
   ]
  ],
  "parts": [
   {
    "rect": [
     106,
     -186,
     108,
     256
    ],
    "base": 48
   }
  ],
  "shadow": [
   52,
   30,
   164,
   36
  ]
 },
 "arch_banner": {
  "label": "旗のアーチ",
  "img": "images/obj_arch_banner.webp",
  "ox": -289.8,
  "oy": -490.9,
  "w": 376.7,
  "h": 547.9,
  "blocks": [
   [
    -87.6,
    -71.2,
    146,
    84
   ],
   [
    -281.1,
    -60.2,
    222.7,
    109.5
   ]
  ],
  "parts": [],
  "shadow": [
   -102.2,
   -5.5,
   182.5,
   36.5
  ]
 },
 "arch_small": {
  "label": "石のアーチ（門）",
  "img": "images/obj_arch_small.webp",
  "ox": -393.3,
  "oy": -373.1,
  "w": 677.2,
  "h": 431.1,
  "blocks": [
   [
    -378,
    -157.5,
    360,
    216
   ],
   [
    42.8,
    -157.5,
    243,
    216
   ]
  ],
  "parts": [],
  "shadow": [
   -49.5,
   4.5,
   315,
   40.5
  ],
  "opens": [
   [
    -25.2,
    -50,
    50.4,
    117
   ]
  ],
  "gate": [
   0,
   -24.8
  ]
 },
 "workbench": {
  "label": "作業台",
  "img": "images/obj_workbench.webp",
  "ox": -150,
  "oy": -228.4,
  "w": 300,
  "h": 248.2,
  "blocks": [
   [
    -135,
    -79.4,
    270,
    91.8
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   12.4,
   141.8,
   12.4
  ]
 },
 "rubble_pile": {
  "label": "瓦礫の山",
  "img": "images/obj_rubble_pile.webp",
  "ox": -215,
  "oy": -250.4,
  "w": 430,
  "h": 272.2,
  "blocks": [
   [
    -193.5,
    -87.1,
    387,
    100.7
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   13.6,
   203.2,
   13.6
  ]
 },
 "tower_base": {
  "label": "崩れた塔の土台",
  "img": "images/obj_tower_base.webp",
  "ox": -190,
  "oy": -339.3,
  "w": 380,
  "h": 364.9,
  "blocks": [
   [
    -159.6,
    -127.7,
    319.2,
    142.3
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   14.6,
   167.6,
   18.2
  ]
 },
 "watchtower": {
  "label": "見張り台",
  "img": "images/obj_watchtower.webp",
  "ox": -150,
  "oy": -344.1,
  "w": 300,
  "h": 362.3,
  "blocks": [
   [
    -114,
    -61.6,
    234,
    72.5
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   7.2,
   122.8,
   18.1
  ]
 },
 "fallen_pillar": {
  "label": "倒れた石柱",
  "img": "images/obj_fallen_pillar.webp",
  "ox": -220,
  "oy": -156.4,
  "w": 440,
  "h": 173.8,
  "blocks": [
   [
    -176,
    -83.4,
    374,
    92.1
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   12.2,
   196.4,
   8.7
  ]
 },
 "chapel_ruin": {
  "label": "崩れた聖堂",
  "img": "images/obj_chapel_ruin.webp",
  "ox": -280,
  "oy": -377.2,
  "w": 560,
  "h": 405.6,
  "blocks": [
   [
    -235.2,
    -109.5,
    487.2,
    125.7
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   16.2,
   255.8,
   20.3
  ]
 },
 "campfire": {
  "label": "焚き火",
  "img": "images/obj_campfire.webp",
  "ox": -120,
  "oy": -177.9,
  "w": 240,
  "h": 193.4,
  "blocks": [
   [
    -91.2,
    -58,
    182.4,
    65.7
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   9.7,
   95.8,
   9.7
  ]
 },
 "leaning_pillar": {
  "label": "水に傾いた石柱",
  "img": "images/obj_leaning_pillar.webp",
  "ox": -227.2,
  "oy": -374,
  "w": 483.3,
  "h": 440,
  "blocks": [
   [
    -82.2,
    -35.2,
    164.3,
    44
   ],
   [
    116,
    -39.6,
    106.3,
    44
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ]
 },
 "water_arch": {
  "label": "水中の崩れたアーチ",
  "img": "images/obj_water_arch.webp",
  "ox": -318.9,
  "oy": -408,
  "w": 664.3,
  "h": 480,
  "blocks": [
   [
    -272.4,
    -38.4,
    192.7,
    48
   ],
   [
    79.7,
    -62.4,
    219.2,
    72
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ],
  "opens": [
   [
    -73.1,
    -72,
    146.2,
    120
   ]
  ],
  "gate": [
   0,
   -25
  ]
 },
 "street_lamp": {
  "label": "傾いた街灯",
  "img": "images/obj_street_lamp.webp",
  "ox": -124,
  "oy": -288,
  "w": 275.6,
  "h": 320,
  "blocks": [
   [
    -33.1,
    -28.8,
    55.1,
    32
   ],
   [
    33.1,
    -38.4,
    63.4,
    44.8
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ]
 },
 "cargo_pile": {
  "label": "木箱と布袋の山",
  "img": "images/obj_cargo_pile.webp",
  "ox": -185.5,
  "oy": -162.8,
  "w": 370.9,
  "h": 175,
  "blocks": [
   [
    -166.9,
    -66.5,
    341.3,
    73.5
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   7,
   179.2,
   8.8
  ]
 },
 "dead_tree": {
  "label": "灰をかぶった枯れ木",
  "img": "images/obj_dead_tree.webp",
  "ox": -118.7,
  "oy": -374.4,
  "w": 237.3,
  "h": 390,
  "blocks": [
   [
    -28.5,
    -23.4,
    57,
    33.1
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   3.9,
   29.9,
   19.5
  ]
 },
 "chapel_gate": {
  "label": "聖堂の入口（門）",
  "img": "images/obj_chapel_gate.webp",
  "ox": -345.7,
  "oy": -427.5,
  "w": 691.5,
  "h": 450,
  "blocks": [
   [
    -345.7,
    -67.5,
    228.2,
    83.2
   ],
   [
    117.5,
    -67.5,
    228.2,
    83.2
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   9,
   311.2,
   22.5
  ],
  "opens": [
   [
    -110.6,
    -67.5,
    221.3,
    85.5
   ]
  ],
  "gate": [
   0,
   -25
  ]
 },
 "braced_pillar": {
  "label": "補強した石の柱",
  "img": "images/obj_braced_pillar.webp",
  "ox": -99.4,
  "oy": -361,
  "w": 198.8,
  "h": 380,
  "blocks": [
   [
    -79.5,
    -34.2,
    163.1,
    47.5
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   7.6,
   85.6,
   19
  ]
 },
 "water_rubble": {
  "label": "水に沈んだ瓦礫の山",
  "img": "images/obj_water_rubble.webp",
  "ox": -295.7,
  "oy": -232,
  "w": 591.5,
  "h": 290,
  "blocks": [
   [
    -260.3,
    -81.2,
    520.5,
    89.9
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ]
 },
 "white_tower": {
  "label": "白い塔",
  "img": "images/obj_white_tower.webp",
  "ox": -105.5,
  "oy": -733.4,
  "w": 211,
  "h": 760,
  "blocks": [
   [
    -67.5,
    -26.6,
    135,
    49.4
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   7.6,
   70.9,
   30.4
  ]
 },
 "broken_tower": {
  "label": "折れた白い塔",
  "img": "images/obj_broken_tower.webp",
  "ox": -133.6,
  "oy": -437.1,
  "w": 267.1,
  "h": 470,
  "blocks": [
   [
    -101.5,
    -42.3,
    203,
    61.1
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   4.7,
   106.6,
   18.8
  ]
 },
 "tower_rubble": {
  "label": "崩れた塔の瓦礫",
  "img": "images/obj_tower_rubble.webp",
  "ox": -325.2,
  "oy": -246.4,
  "w": 650.5,
  "h": 280,
  "blocks": [
   [
    -286.2,
    -92.4,
    578.9,
    103.6
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   2.8,
   303.9,
   11.2
  ]
 },
 "tower_rubble2": {
  "label": "崩れた塔の瓦礫（横長）",
  "img": "images/obj_tower_rubble2.webp",
  "ox": -334.1,
  "oy": -278.4,
  "w": 668.1,
  "h": 320,
  "blocks": [
   [
    -300.6,
    -112,
    601.3,
    121.6
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   3.2,
   315.7,
   12.8
  ]
 },
 "crater": {
  "label": "円く抉れた窪み",
  "img": "images/obj_crater.webp",
  "ox": -330,
  "oy": 0,
  "w": 660,
  "h": 524.2,
  "blocks": [],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ],
  "decal": true
 },
 "mark_line": {
  "label": "紋様の線（まっすぐ）",
  "img": "images/obj_mark_line.webp",
  "ox": -380,
  "oy": 0,
  "w": 760,
  "h": 383,
  "blocks": [],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ],
  "decal": true
 },
 "mark_cross": {
  "label": "紋様の線（交差）",
  "img": "images/obj_mark_cross.webp",
  "ox": -250,
  "oy": 0,
  "w": 500,
  "h": 246.1,
  "blocks": [],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ],
  "decal": true
 },
 "tower_gate": {
  "label": "塔の入口",
  "img": "images/obj_tower_gate.webp",
  "ox": -313.9,
  "oy": -516.8,
  "w": 640.5,
  "h": 680,
  "blocks": [
   [
    -134.5,
    -68,
    76.9,
    81.6
   ],
   [
    57.6,
    -68,
    89.7,
    81.6
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   6.8,
   40.4,
   27.2
  ],
  "opens": [
   [
    -57.6,
    -68,
    115.3,
    95.2
   ]
  ],
  "gate": [
   0,
   -25
  ]
 },
 "xmas_tree": {
  "label": "クリスマスツリー",
  "img": "images/obj_xmas_tree.webp",
  "ox": -276.6,
  "oy": -678.6,
  "w": 553.1,
  "h": 720,
  "blocks": [
   [
    -191.4,
    -102.6,
    369,
    133.2
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   7.2,
   193.7,
   25.2
  ]
 },
 "xmas_stall": {
  "label": "屋台",
  "img": "images/obj_xmas_stall.webp",
  "ox": -145.4,
  "oy": -282.8,
  "w": 290.8,
  "h": 300,
  "blocks": [
   [
    -121.2,
    -96.7,
    248.1,
    109.5
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   3,
   130.3,
   10.5
  ]
 },
 "xmas_lamp": {
  "label": "雪の街灯",
  "img": "images/obj_xmas_lamp.webp",
  "ox": -45.3,
  "oy": -311,
  "w": 90.6,
  "h": 330,
  "blocks": [
   [
    -21.5,
    -27.2,
    46.2,
    41.2
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   3.3,
   24.3,
   11.6
  ]
 },
 "xmas_bell_drop": {
  "label": "聖夜の鈴（落とし物）",
  "img": "images/obj_xmas_bell_drop.webp?v=2302",
  "ox": -25.0,
  "oy": -44,
  "w": 50,
  "h": 50,
  "blocks": [],
  "parts": [],
  "shadow": [0, 2, 11.0, 4.0]
 },
 "xmas_bag_drop": {
  "label": "鈴の袋（落とし物）",
  "img": "images/obj_xmas_bag_drop.webp?v=2302",
  "ox": -28.0,
  "oy": -50,
  "w": 56,
  "h": 56,
  "blocks": [],
  "parts": [],
  "shadow": [0, 2, 12.3, 4.5]
 },
 "xmas_lamp_plain": {
  "label": "雪の街灯（リボンなし）",
  "img": "images/obj_xmas_lamp_plain.webp",
  "ox": -45.3,
  "oy": -311,
  "w": 90.6,
  "h": 330,
  "blocks": [
   [
    -21.5,
    -27.2,
    46.2,
    41.2
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   3.3,
   24.3,
   11.6
  ]
 },
 "xmas_lamp_red": {
  "label": "雪の街灯（赤リボン）",
  "img": "images/obj_xmas_lamp_red.webp",
  "dimImg": "images/obj_xmas_lamp_red_off.webp",
  "ox": -45.3,
  "oy": -311,
  "w": 90.6,
  "h": 330,
  "blocks": [
   [
    -21.5,
    -27.2,
    46.2,
    41.2
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   3.3,
   24.3,
   11.6
  ]
 },
 "xmas_lamp_green": {
  "label": "雪の街灯（緑リボン）",
  "img": "images/obj_xmas_lamp_green.webp",
  "dimImg": "images/obj_xmas_lamp_green_off.webp",
  "ox": -45.3,
  "oy": -311,
  "w": 90.6,
  "h": 330,
  "blocks": [
   [
    -21.5,
    -27.2,
    46.2,
    41.2
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   3.3,
   24.3,
   11.6
  ]
 },
 "xmas_lamp_gold": {
  "label": "雪の街灯（金リボン）",
  "img": "images/obj_xmas_lamp_gold.webp",
  "dimImg": "images/obj_xmas_lamp_gold_off.webp",
  "ox": -45.3,
  "oy": -311,
  "w": 90.6,
  "h": 330,
  "blocks": [
   [
    -21.5,
    -27.2,
    46.2,
    41.2
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   3.3,
   24.3,
   11.6
  ]
 },
 "xmas_lamp_white": {
  "label": "雪の街灯（白リボン）",
  "img": "images/obj_xmas_lamp_white.webp",
  "dimImg": "images/obj_xmas_lamp_white_off.webp",
  "ox": -45.3,
  "oy": -311,
  "w": 90.6,
  "h": 330,
  "blocks": [
   [
    -21.5,
    -27.2,
    46.2,
    41.2
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   3.3,
   24.3,
   11.6
  ]
 },
 "snowman": {
  "label": "雪だるま",
  "img": "images/obj_snowman.webp",
  "ox": -73.3,
  "oy": -188.5,
  "w": 146.5,
  "h": 200,
  "blocks": [
   [
    -50.3,
    -40.5,
    108.5,
    49
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   2,
   57,
   7
  ]
 },
 "gift_pile": {
  "label": "プレゼントの山",
  "img": "images/obj_gift_pile.webp",
  "ox": -113.6,
  "oy": -160.2,
  "w": 227.1,
  "h": 170,
  "blocks": [
   [
    -96,
    -66.7,
    192.2,
    73.9
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   1.7,
   100.9,
   6
  ]
 },
 "xmas_fountain": {
  "label": "凍った噴水",
  "img": "images/obj_xmas_fountain.webp",
  "ox": -174.2,
  "oy": -254.5,
  "w": 348.4,
  "h": 270,
  "blocks": [
   [
    -141,
    -119.5,
    282.8,
    131
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   2.7,
   148.4,
   9.5
  ]
 },
 "snow_bench": {
  "label": "雪のベンチ",
  "img": "images/obj_snow_bench.webp",
  "ox": -213.9,
  "oy": -282.8,
  "w": 427.7,
  "h": 300,
  "blocks": [
   [
    -161.7,
    -66.8,
    343.5,
    79.5
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   3,
   180.3,
   10.5
  ]
 },
 "house_gate": {
  "label": "家の入口",
  "img": "images/obj_house_gate.webp",
  "ox": -220.3,
  "oy": -372,
  "w": 440.6,
  "h": 400,
  "blocks": [
   [
    -215.3,
    -92,
    146,
    108
   ],
   [
    65.8,
    -92,
    148.1,
    108
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   4,
   185,
   14
  ],
  "opens": [
   [
    -69,
    -92,
    134.7,
    120
   ]
  ],
  "gate": [
   0,
   -25
  ]
 },
 "clock_gate": {
  "label": "時計塔の入口",
  "img": "images/obj_clock_gate.webp",
  "ox": -266.3,
  "oy": -558,
  "w": 532.6,
  "h": 600,
  "blocks": [
   [
    -245.7,
    -138,
    180.8,
    162
   ],
   [
    66.7,
    -138,
    179.9,
    162
   ]
  ],
  "parts": [],
  "shadow": [
   0,
   6,
   223.7,
   21
  ],
  "opens": [
   [
    -64.4,
    -138,
    131.1,
    180
   ]
  ],
  "gate": [
   0,
   -25
  ]
 },
 "gift_box": {
  "label": "小さなプレゼント",
  "img": "images/obj_gift_box.webp",
  "ox": -29,
  "oy": -52.4,
  "w": 58,
  "h": 61.6,
  "blocks": [],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ]
 },
 "santa_hat": {
  "label": "サンタの帽子",
  "img": "images/obj_santa_hat.webp",
  "ox": -48,
  "oy": -47.9,
  "w": 96,
  "h": 56.3,
  "blocks": [],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ]
 },
 "santa_bells": {
  "label": "サンタの鈴",
  "img": "images/obj_santa_bells.webp",
  "ox": -48,
  "oy": -53.5,
  "w": 96,
  "h": 62.9,
  "blocks": [],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ]
 },
 "santa_steps": {
  "label": "サンタの足跡",
  "img": "images/obj_santa_steps.webp",
  "ox": -260,
  "oy": 0,
  "w": 520,
  "h": 224.2,
  "blocks": [],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ],
  "decal": true
 },
 "snow_drift": {
  "label": "雪の吹き溜まり",
  "img": "images/obj_snow_drift.webp",
  "ox": -210,
  "oy": 0,
  "w": 420,
  "h": 199.1,
  "blocks": [],
  "parts": [],
  "shadow": [
   0,
   0,
   0,
   0
  ],
  "decal": true
 }
};
