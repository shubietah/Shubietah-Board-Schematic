/* Shubietah KB visuals: component symbols, tool diagrams, power sequence chart.
   Self-contained add-on. It only reads the page after each render and adds SVG,
   so it does not depend on how the views are written. Uses the KB's own globals
   CHIPINFO (optional) and CSS variables. */
(function(){
"use strict";
const NS='fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const F='fill="currentColor" stroke="none"';
// 32x32 schematic-style symbols
const SYM={
 ic:`<rect x="9" y="6" width="14" height="20" rx="1.5"/><path d="M5 10h4M5 14h4M5 18h4M5 22h4M23 10h4M23 14h4M23 18h4M23 22h4"/><circle cx="12.5" cy="9.5" r="1.2" ${F}/>`,
 res:`<path d="M2 16h6l2-5 3 10 3-10 3 10 3-10 2 5h6"/>`,
 cap:`<path d="M2 16h11M19 16h11M13 7v18M19 7v18"/>`,
 capel:`<path d="M2 16h11M13 7v18M30 16h-9M22 7c-3 5-3 13 0 18M6 8h4M8 6v4"/>`,
 ind:`<path d="M1 18h4a3.5 3.5 0 0 1 7 0a3.5 3.5 0 0 1 7 0a3.5 3.5 0 0 1 7 0h5"/>`,
 diode:`<path d="M2 16h9M21 16h9M21 8v16"/><path d="M11 8v16l10-8z" fill="currentColor" fill-opacity=".25"/>`,
 mosfet:`<path d="M3 22h8M11 10v12M14 8v4M14 14v4M14 20v4M14 10h8V3M14 22h8v7M14 16h8v6"/><path d="M15 16l4.5-2.6v5.2z" ${F}/>`,
 fuse:`<path d="M2 16h6M24 16h6M8 16h16"/><rect x="8" y="11" width="16" height="10" rx="1"/>`,
 batt:`<path d="M2 16h9M20 16h10M11 8v16M17 8v16M14 12v8M20 12v8M4 9h4M6 7v4"/>`,
 conn:`<rect x="5" y="9" width="22" height="14" rx="2"/><path d="M10 13v6M14 13v6M18 13v6M22 13v6"/>`,
 flash:`<rect x="9" y="8" width="14" height="16" rx="1.5"/><path d="M5 11h4M5 14.5h4M5 18h4M5 21.5h4M23 11h4M23 14.5h4M23 18h4M23 21.5h4M12.5 13h7M12.5 16h7M12.5 19h7"/>`,
 cpu:`<rect x="8" y="8" width="16" height="16" rx="1.5"/><rect x="12" y="12" width="8" height="8" fill="currentColor" fill-opacity=".25"/><path d="M12 4v4M16 4v4M20 4v4M12 24v4M16 24v4M20 24v4M4 12h4M4 16h4M4 20h4M24 12h4M24 16h4M24 20h4"/>`,
 ec:`<rect x="9" y="9" width="14" height="14" rx="1"/><path d="M12 5v4M15 5v4M18 5v4M21 5v0M12 23v4M15 23v4M18 23v4M5 12h4M5 15h4M5 18h4M23 12h4M23 15h4M23 18h4M14 16h4M20 21v4"/><circle cx="12.5" cy="12.5" r="1.2" ${F}/>`,
 gpu:`<rect x="3" y="7" width="26" height="15" rx="2"/><circle cx="12" cy="14.5" r="4.5"/><circle cx="12" cy="14.5" r="1" ${F}/><path d="M20 11h5M20 14.5h5M20 18h5M7 22v3M10 22v3M13 22v3M16 22v3M19 22v3"/>`,
 ram:`<rect x="2" y="9" width="28" height="12" rx="1"/><rect x="5" y="12" width="5" height="5"/><rect x="13.5" y="12" width="5" height="5"/><rect x="22" y="12" width="5" height="5"/><path d="M5 21v3M8 21v3M11 21v3M14 21v3M19 21v3M22 21v3M25 21v3"/>`,
 charger:`<rect x="8" y="5" width="16" height="22" rx="1.5"/><path d="M4 10h4M4 16h4M4 22h4M24 10h4M24 16h4M24 22h4"/><path d="M17.5 8l-4.5 8h5l-3 8" stroke-width="2.2"/>`,
 pd:`<rect x="3" y="10" width="26" height="12" rx="6"/><rect x="9" y="14.5" width="14" height="3" rx="1.5" ${F}/>`,
 ldo:`<rect x="9" y="8" width="14" height="12" rx="1"/><path d="M2 12h7M23 12h7M16 20v5M12 25h8M14 28h4"/><path d="M12 15h3M17 15h3" stroke-width="1.6"/>`,
 vrm:`<rect x="2" y="9" width="11" height="14" rx="1"/><path d="M13 16h2a2.5 2.5 0 0 1 5 0a2.5 2.5 0 0 1 5 0h5M27 16v4M24 20h6M24 23h6M5 13h5M5 19h5"/>`,
 sw:`<path d="M2 21h7M23 21h7M10.5 20l11-7M16 4v4M16 10v2"/><circle cx="9.5" cy="21" r="1.6"/><circle cx="22.5" cy="21" r="1.6"/>`,
 power:`<path d="M10.5 9a9 9 0 1 0 11 0M16 5v11"/>`,
 screen:`<rect x="3" y="5" width="26" height="17" rx="2"/><path d="M11 27h10M16 22v5"/>`,
 pcb:`<rect x="3" y="5" width="26" height="22" rx="2"/><path d="M7 10h6l3 3h3M7 22h5"/><circle cx="7" cy="10" r="1" ${F}/><path d="M23 5l-3 6 4 4-3 6 2 6" stroke="var(--red,#e5534b)"/>`,
 liquid:`<path d="M16 4c5 7 9 11 9 16a9 9 0 0 1-18 0c0-5 4-9 9-16z"/><path d="M12 20a4 4 0 0 0 4 4"/>`,
 unknown:`<circle cx="16" cy="16" r="12"/><path d="M12.5 12.5a3.5 3.5 0 1 1 5 3.2c-1.2.6-1.5 1.3-1.5 2.8M16 22v.5"/>`,
 burnt:`<path d="M16 4c1 5 7 7 7 14a7 7 0 0 1-14 0c0-4 2-6 4-8 0 3 1 4 2 5 0-5-1-8 1-11z"/>`,
 other:`<circle cx="9" cy="16" r="2" ${F}/><circle cx="16" cy="16" r="2" ${F}/><circle cx="23" cy="16" r="2" ${F}/>`
};
const LABEL={ic:"Integrated circuit",res:"Resistor",cap:"Capacitor",capel:"Polarised capacitor",ind:"Inductor",diode:"Diode",mosfet:"N-channel MOSFET",fuse:"Fuse",batt:"Battery",conn:"Connector",flash:"SPI flash / BIOS chip",cpu:"CPU / chipset",ec:"Embedded controller (EC)",gpu:"Graphics (GPU)",ram:"Memory (RAM)",charger:"Charger IC",pd:"USB-C PD controller",ldo:"Voltage regulator",vrm:"VRM / DrMOS power stage",sw:"Load switch",power:"Power button",screen:"Screen / cable",pcb:"PCB damage",liquid:"Liquid damage",unknown:"Cause not found",burnt:"Burnt component",other:"Other"};
const TYPE={"Other IC":"ic","Not found":"unknown","Connector":"conn","Capacitor (MLCC)":"cap","MOSFET":"mosfet","BIOS chip / firmware":"flash","CPU / chipset":"cpu","PCB damage":"pcb","Liquid damage":"liquid","LDO / regulator":"ldo","EC":"ec","Resistor / current sense":"res","GPU":"gpu","Battery":"batt","Diode / TVS":"diode","Keyboard / power button":"power","Fuse":"fuse","Screen / cable":"screen","RAM":"ram","Charger IC":"charger","DrMOS / VRM":"vrm","Other":"other","PD controller":"pd","Coil / inductor":"ind","Capacitor (electrolytic)":"capel","Load switch":"sw","Capacitor (tantalum / polymer)":"capel","Burnt component":"burnt"};
// part number -> symbol, first match wins
const RULES=[
 [/BATTERY|GAUGE|^BQ ?[24]0Z|^BQ27/,"batt"],
 [/LOAD SWITCH|^TPS22|^SY628|^SLG5|^EM52|^AOZ13|^RT974/,"sw"],
 [/TRISTAR|HYDRA|PD CONTROLLER|PD CHIP|USB-C|^TPS659|^CYPD|^CD3[23]\d|^SN2[0-9]{3}|^RTS54/,"pd"],
 [/CHARG|^BQ|^ISL9[2-5]\d{2}[A-Z]?$|^ISL88|^ISL625|^1610A|^MAX1?7\d{3}|^MAX8/,"charger"],
 [/DRMOS|VRM|^A694|^8690|^UP95|^UP16|^RT36|^RT88|^NCP81|^ISL95\d{3}|^ISL62[89]|^TDA21|^FDMF|^MP294|^MP86|^SIC6/,"vrm"],
 [/MOSFET|^AO[NDS]\d|^75\d\d|^74\d\d$|^4(40[79]|410|423|435|468|80[03])$|^6414|^QM\d|^QP8|^SI[0-9]{4}|^SI[RS]\d|^BSC|^CSD|^IRF|^2SK|^2N7002|^NTMF|^FDMS|^FDS\d|^SM4\d|^RJK|^P0\d{3}|^PK6|^PE6|^EMB|^MDV|^K\d{2}A|^NVMF|^TA1750|^PQ\d+$|^Q\d{1,5}$/,"mosfet"],
 [/BIOS|EEPROM|^M95\d|^24C\d|^93C\d|^W25|^MX25|^25Q|^25X|^GD25|^EN25|^SST25|^H26M|EMMC|^KLM/,"flash"],
 [/\bEC\b|^IT8[0-9]|^IT5\d|^ITE|^KB9|^KB3|^ENE|^NPCE|^NPCX|^MEC1|NUVOTON|^IT89|^SMC$/,"ec"],
 [/^S[RL][0-9A-Z]{3}$|ATOM|CPU|CHIPSET|SNAPDRAGON|PCH/,"cpu"],
 [/GPU|^M9\d(-|$)|^216-|^215-|^GP1\d\d|^GA10|^TU1\d\d|^AD10/,"gpu"],
 [/DDR|^H5[AT]|^K4[ABEFU]|^MT4[01]|^MT5[23]|^MT6[12]|^NT5/,"ram"],
 [/REGULATOR|LDO|^TPS5\d|^TPS62|^RT8[0-9]|^RT6\d|^SY8|^APW|^NB6|^LM78|^78\d\d$|^LM317|^LM2596|^1117|^AMS1117|^TL431|^LP8|^5112\d|^G5\d|^UP7\d|^UP1\d/,"ldo"],
 [/TVS|DIODE|ZENER|^SS\d|^SK\d|^SB\d|^BAT\d|^BAV|^BAS|^1N\d|^RB\d|^D\d{3,4}$/,"diode"],
 [/COIL|INDUCTOR|^PL\d{2,4}$|^L\d{3,4}$/,"ind"],
 [/FUSE|^PF\d+$|^F\d{2,4}$/,"fuse"],
 [/CAPACITOR|^PC\d{2,4}$|^C\d{3,4}$/,"cap"],
 [/RESISTOR|SHUNT|^PR\d{2,4}$|^R\d{3,4}$/,"res"],
 [/CONNECTOR|^PJ\d+$|^J\d{3,4}$/,"conn"],
 [/POWER BUTTON|KEYBOARD/,"power"]
];
const INFO_RULES=[[/battery gauge|fuel gauge/,"batt"],[/load switch/,"sw"],[/power delivery|usb-c pd/,"pd"],[/charger|charging controller/,"charger"],[/multiphase|core voltage|vcore|drmos|power stage/,"vrm"],[/mosfet/,"mosfet"],[/embedded controller/,"ec"],[/spi flash|bios chip|emmc/,"flash"],[/regulator|buck|ldo|pwm controller/,"ldo"],[/diode|tvs/,"diode"],[/inductor/,"ind"]];
const cache={};
function symKey(k){
 if(k in cache)return cache[k];
 let s=TYPE[k];
 if(!s){const u=String(k).toUpperCase().trim();for(const[re,v]of RULES)if(re.test(u)){s=v;break}}
 if(!s){try{const t=String((typeof CHIPINFO!="undefined"&&CHIPINFO[k])||"").toLowerCase();if(t)for(const[re,v]of INFO_RULES)if(re.test(t)){s=v;break}}catch(e){}}
 return cache[k]=s||"ic";
}
const svg=(key,size,cls)=>`<svg class="${cls||"ksym"}" width="${size}" height="${size}" viewBox="0 0 32 32" ${NS} aria-hidden="true">${SYM[key]||SYM.ic}</svg>`;

// Tool diagrams (viewBox 0 0 220 80)
const T=(x,y,s,a)=>`<text x="${x}" y="${y}" ${a||""} fill="currentColor" stroke="none" font-size="11" font-family="ui-monospace,Consolas,monospace">${s}</text>`;
const zig=(x,y,w)=>{const n=6,d=w/n;let p=`M${x} ${y}`;for(let i=0;i<n;i++)p+=`l${d/2} ${i%2?5:-5}l${d/2} ${i%2?-5:5}`;return p};
const zr=w=>{const d=w/6;let p="";for(let i=0;i<6;i++)p+=`l${d/2} ${i%2?5:-5}l${d/2} ${i%2?-5:5}`;return p};
const zigV=(x,y,h)=>{const n=6,d=h/n;let p=`M${x} ${y}`;for(let i=0;i<n;i++)p+=`l${i%2?5:-5} ${d/2}l${i%2?-5:5} ${d/2}`;return p};
const gnd=(x,y)=>`<path d="M${x} ${y}v6M${x-8} ${y+6}h16M${x-5} ${y+10}h10M${x-2} ${y+14}h4"/>`;
const dot=(x,y)=>`<circle cx="${x}" cy="${y}" r="2.5" fill="currentColor" stroke="none"/>`;
const ACC='stroke="var(--accent)"';
const DIAG={
 "SMD resistor code":`<rect x="60" y="22" width="100" height="36" rx="3" fill="#1b1b1b" stroke="#888"/><rect x="60" y="22" width="14" height="36" fill="#c8c8c8" stroke="#888"/><rect x="146" y="22" width="14" height="36" fill="#c8c8c8" stroke="#888"/><text x="110" y="46" text-anchor="middle" fill="#fff" stroke="none" font-size="16" font-family="ui-monospace,Consolas,monospace">103</text>${T(166,30,"10 × 10³")}${T(166,46,"= 10 kΩ")}`,
 "Capacitor code":`<path d="M30 40h62M108 40h62M92 18v44M108 18v44"/>${T(118,22,"104")}${T(118,62,"10×10⁴ pF")}${T(118,76,"= 100 nF")}`,
 "Inductor / coil code":`<path d="M20 50h20a10 10 0 0 1 20 0a10 10 0 0 1 20 0a10 10 0 0 1 20 0a10 10 0 0 1 20 0h20"/>${T(150,34,"2R2")}${T(150,50,"= 2.2 µH")}${T(150,66,"R = point")}`,
 "Ohm's law and power":`<path d="M20 70L60 10L100 70z"/><path d="M36 46h48M60 46v24"/>${T(55,36,"V")}${T(40,64,"I")}${T(72,64,"R")}${T(118,26,"V = I × R")}${T(118,44,"I = V / R")}${T(118,62,"P = V × I")}`,
 "Voltage divider / regulator feedback":`<path d="M8 30h22${zr(50)}h40${zr(50)}h18v14"/>${gnd(188,44)}<path d="M120 30v26" ${ACC}/>${dot(120,30)}${T(4,22,"Vin")}${T(44,18,"R1")}${T(134,18,"R2")}${T(100,72,"Vout",ACC.replace("stroke","fill"))}${T(4,52,"Vout = Vin·R2")}${T(4,66,"     /(R1+R2)")}`,
 "Parallel / series resistors":`<path d="M10 40h25M35 20v40M35 20h20${zr(50)}h20v40M35 60h20${zr(50)}h20M125 40h25"/>${dot(35,40)}${dot(125,40)}${T(70,10,"R1")}${T(70,78,"R2")}${T(150,28,"1/R=")}${T(150,44,"1/R1+1/R2")}`,
 "LED series resistor":`<path d="M8 40h20${zr(44)}h28M100 28v24l20-12zM120 28v24M120 40h30v12"/><path d="M106 22l6-8M114 24l6-8M109 15l3-1 0 3M117 17l3-1 0 3" stroke-width="1.5"/>${gnd(150,52)}${T(4,30,"V+")}${T(40,28,"R")}${T(96,66,"Vf")}${T(150,22,"R =")}${T(150,36,"(V−Vf)/I")}`,
 "Feedback resistor for a wanted output":`<rect x="6" y="8" width="44" height="34" rx="3"/>${T(14,29,"REG")}<path d="M50 20h14${zr(40)}h14${zr(40)}h12v10"/>${gnd(170,30)}<path d="M118 20v40H28V42" ${ACC}/>${dot(64,20)}${dot(118,20)}${T(56,12,"Vout")}${T(78,40,"R1")}${T(132,40,"R2")}${T(34,56,"FB")}${T(80,74,"Vout=Vref(1+R1/R2)")}`,
 "Current sense (shunt) resistor":`<path d="M8 50h50${zr(60)}h50"/><path d="M58 50v-26h10M118 50v-26h-10"/><circle cx="88" cy="24" r="12"/>${T(83,28,"V")}${T(76,72,"Rshunt")}${T(150,32,"I = V / R")}<path d="M170 50h20m-6-4 6 4-6 4"/>`,
 "Power loss (I²R, MOSFET Rds(on))":`<g transform="translate(40 8) scale(2)"><path d="M3 22h8M11 10v12M14 8v4M14 14v4M14 20v4M14 10h8V3M14 22h8v7M14 16h8v6"/><path d="M15 16l4.5-2.6v5.2z" fill="currentColor" stroke="none"/></g><path d="M100 10v20m-4-6 4 6 4-6" ${ACC}/>${T(108,22,"I")}${T(120,48,"P = I² × R")}`,
 "RC time constant and cutoff":`<path d="M8 30h20${zr(44)}h28v14M86 44h20M86 50h20M96 50v6"/>${gnd(96,56)}${T(40,18,"R")}${T(112,52,"C")}<path d="M140 66c10-40 30-50 70-52" ${ACC}/><path d="M140 66h72M140 10v56" stroke-width="1"/>${T(150,78,"τ = R·C")}`,
 "NTC thermistor temperature":`<path d="M20 40h30M150 40h30"/><rect x="50" y="28" width="100" height="24" rx="2"/><path d="M60 62L140 18h12"/>${T(156,66,"−t°")}${T(70,78,"R falls as it heats")}`,
 "Buck converter duty and ripple":`<path d="M6 30h20M26 30l20-10M46 30h20a8 8 0 0 1 16 0a8 8 0 0 1 16 0a8 8 0 0 1 16 0h40M66 30v18M156 30v12M146 42h20M146 48h20M156 48v4"/><path d="M58 60h16l-8-12z" fill="currentColor" fill-opacity=".2"/><path d="M58 48h16M66 60v4"/>${gnd(66,64)}${gnd(156,52)}${T(2,22,"Vin")}${T(30,12,"SW")}${T(90,18,"L")}${T(162,24,"Vout")}${T(170,70,"D=Vo/Vi")}`,
 "Battery energy and runtime":`<path d="M10 40h40M50 24v32M58 32v16M66 24v32M74 32v16M74 40h40"/>${T(42,18,"+")}${T(120,32,"Wh = mAh×V/1000")}${T(120,50,"h = Wh / W")}`,
 "Capacitors in parallel / series":`<path d="M10 40h20M30 20v40M30 20h30M66 20h30v40M30 60h30M66 60h30M96 40h20M60 10v20M66 10v20M60 50v20M66 50v20"/>${dot(30,40)}${dot(96,40)}${T(124,32,"C = C1+C2")}${T(124,50,"(parallel)")}`,
 "Crystal load capacitance":`<path d="M10 30h40M50 20v20M80 20v20M80 30h40M50 30v0"/><rect x="56" y="18" width="18" height="24" rx="1"/><path d="M30 30v14M22 44h16M22 50h16M30 50v4M100 30v14M92 44h16M92 50h16M100 50v4"/>${gnd(30,54)}${gnd(100,54)}${T(12,48,"C1")}${T(110,48,"C2")}${T(130,30,"CL = C1·C2/")}${T(130,46,"(C1+C2)+Cs")}`,
 "Frequency to period":`<path d="M10 60h20V20h40v40h40V20h40v40h20"/><path d="M30 72h80M30 68v8M110 68v8" ${ACC}/>${T(62,14,"T = 1 / f")}${T(64,70,"T")}`
};
function diagSvg(name){const b=DIAG[name];return b?`<svg class="kdiag" viewBox="0 0 220 80" ${NS} role="img" aria-label="${name} diagram">${b}</svg>`:""}

// Power sequence timing chart
const PSEQ=[
 ["Adapter input","19 V"],["Main rail (charger)","12–19 V"],["ALW 3.3 V / 5 V","3.3 / 5 V"],["EC power + reset","3.3 V"],
 ["Power button","press = low"],["RSMRST#","3.3 V"],["SLP_S5# / S4# / S3#","3.3 V"],["Memory rails","1.2 / 1.35 V"],
 ["System rails (S0)","3.3 / 5 / 1.8 / 1.05 V"],["CPU Vcore","0.7–1.3 V"],["Power-good","3.3 V"],["PLTRST# → BIOS","3.3 V"]
];
function powerChart(){
 const L=170,X0=L+12,W=780,STEP=40,RH=30,top=24,lo=20,hi=6;
 const H=top+PSEQ.length*RH+30;
 let g=`<path d="M${X0} ${H-18}H${W-12}" stroke-width="1"/><path d="M${W-18} ${H-22}l6 4-6 4" stroke-width="1"/>${T(W-60,H-4,"time →")}`;
 const press=X0+4*STEP+10;
 g+=`<path d="M${press} ${top-14}V${H-22}" stroke-dasharray="3 4" stroke-width="1" ${ACC}/>${T(press+4,top-6,"power button pressed",ACC.replace("stroke","fill"))}`;
 PSEQ.forEach(([name,v],i)=>{
  const y=top+i*RH,yl=y+lo,yh=y+hi,x=X0+i*STEP+(i>=4?10:0)+(i>=5?12:0);
  g+=`<g class="pseq-row" data-i="${i}"><rect x="0" y="${y}" width="${W}" height="${RH}" fill="transparent" stroke="none"/>`;
  g+=`<text x="${L}" y="${y+18}" text-anchor="end" fill="currentColor" stroke="none" font-size="12">${i+1}. ${name}</text>`;
  let d;
  if(i==4){const xa=X0+3*STEP;d=`M${X0} ${yl}H${xa}V${yh}H${press}V${yl}H${press+18}V${yh}H${W-12}`}
  else d=`M${X0} ${yl}H${x}l4 ${hi-lo}H${W-12}`;
  g+=`<path d="${d}" stroke="var(--accent)" stroke-width="2"/>`;
  g+=`<text x="${(i==4?press+24:x+10)}" y="${yh+-1}" fill="var(--muted)" stroke="none" font-size="10.5" font-family="ui-monospace,Consolas,monospace">${v}</text></g>`;
 });
 return `<div class="card kpseq" style="margin-bottom:12px;overflow:auto"><b>Power-up timing</b> <span class="muted" style="font-size:12px">Each line goes high when that stage is present. The first line that stays low is where to look. Hover a line to find it in the table.</span>
 <svg viewBox="0 0 ${W} ${H}" style="min-width:640px;width:100%;margin-top:8px;font-family:system-ui,sans-serif" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Laptop power-up timing chart">${g}</svg></div>`;
}

function photoLink(k){return `<a class="pill" target="_blank" rel="noopener" href="https://www.google.com/search?tbm=isch&q=${encodeURIComponent(k+(TYPE[k]?" electronic component":" chip"))}">See photos ↗</a>`}

function decorate(){
 const view=document.getElementById("view");if(!view)return;
 view.querySelectorAll("a.pill.chip:not([data-ks])").forEach(a=>{
  a.setAttribute("data-ks","1");
  const m=(a.getAttribute("href")||"").match(/chip\/([^/]*)$/);if(!m)return;
  let k;try{k=decodeURIComponent(m[1])}catch(e){return}
  a.insertAdjacentHTML("afterbegin",svg(symKey(k),14));a.title=LABEL[symKey(k)];
 });
 const h=location.hash;
 if(/^#(?:s\/[^/]*\/)?chip\//.test(h)&&!view.querySelector(".ksym-card")){
  const h1=view.querySelector("h1");if(h1){const k=h1.textContent.trim(),s=symKey(k);
   h1.insertAdjacentHTML("afterend",`<div class="card ksym-card"><div class="ksym-big">${svg(s,72,"ksym")}</div><div><b>${LABEL[s]}</b><div class="muted" style="font-size:12.5px;margin:4px 0 8px">${TYPE[k]?"Schematic symbol for this component type.":"Generic schematic symbol for this kind of part, not a photo of the exact chip. Check the marking and package on the board."}</div>${photoLink(k)}</div></div>`)}
 }
 if(/^#tools/.test(h)||/^#s\/[^/]*\/tools/.test(h)){
  view.querySelectorAll(".card > b:first-child").forEach(b=>{
   const name=b.textContent.trim(),d=DIAG[name];
   if(d&&!b.parentNode.querySelector(".kdiag"))b.insertAdjacentHTML("afterend",diagSvg(name));
  });
 }
 if(/^#(?:s\/Laptop\/)?power/.test(h)&&!view.querySelector(".kpseq")){
  const t=view.querySelector("table");const card=t&&t.closest(".card");
  if(card){card.insertAdjacentHTML("beforebegin",powerChart());
   const rows=[...t.querySelectorAll("tr")].slice(1);
   view.querySelectorAll(".pseq-row").forEach(g=>{const r=rows[+g.dataset.i];if(!r)return;
    g.addEventListener("mouseenter",()=>{g.classList.add("on");r.classList.add("pseq-on")});
    g.addEventListener("mouseleave",()=>{g.classList.remove("on");r.classList.remove("pseq-on")});
    g.addEventListener("click",()=>r.scrollIntoView({behavior:"smooth",block:"center"}));
   });
  }
 }
}
const css=document.createElement("style");
css.textContent=`.ksym{vertical-align:-3px;margin-right:5px;color:var(--accent);flex:none}
.ksym-card{display:flex;gap:16px;align-items:center;margin-bottom:14px}
.ksym-big{width:96px;height:96px;flex:none;display:flex;align-items:center;justify-content:center;border:1px solid var(--line);border-radius:10px;background:var(--panel2)}
.ksym-big .ksym{margin:0;vertical-align:0}
.kdiag{display:block;width:100%;max-width:300px;height:auto;margin:8px 0 2px;color:var(--muted)}
.kdiag text{font-size:11px}
.pseq-row{cursor:pointer}.pseq-row.on rect{fill:var(--panel2)}
tr.pseq-on td{background:var(--panel2);color:var(--accent)}`;
document.head.appendChild(css);
const view=document.getElementById("view");
if(view)new MutationObserver(decorate).observe(view,{childList:true});
decorate();
window.KBVIS={symKey,svg,SYM,DIAG};
})();
