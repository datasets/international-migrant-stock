# Fact check: international-migrant-stock

Claims (README "What stands out" and PACK.md): world international migrant stock 153,916,063 at mid-1990 and 304,021,813 at mid-2024 (1.98 times; "nearly doubled"); world population 5.33 billion to 8.16 billion (+53%); migrants' share of world population 2.9% (1990) and 3.7% (2024), about one in 27. Largest destination in 2024: United States, 52.4 million, 17% of the world total, 15% of its population; then Germany 16.8 million, Saudi Arabia 13.7 million (foreign-citizen basis), United Kingdom 11.8 million, France 9.2 million (foreign-born basis). Largest origins in 2024: India 18.5 million, China 11.7 million, Mexico 11.6 million. Origin "Other" 22.1 million (7%). In 2024: 233 countries and areas; 180 on a foreign-born basis, 46 on a foreign-citizen basis, 159 with refugees added; US 52.4 million against 42.3 million for Germany, Saudi Arabia and the UK combined. The 60 reassessed countries and areas and the 51.7 million forcibly displaced come from the UN documentation, not the CSVs.

Recompute (run in the dataset root; Node 18+, no dependencies):

```sh
node -e 'const L=f=>{const [h,...r]=require("fs").readFileSync(f,"utf8").trim().split("\n");const H=h.split(",");return r.map(l=>{const v=l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(x=>x.replace(/,$/,"").replace(/^"|"$/g,""));return Object.fromEntries(H.map((k,i)=>[k,v[i]]))})}; const D=L("data/by-destination.csv"),O=L("data/by-origin.csv"); const W=y=>D.find(r=>r.location_code=="900"&&r.year==y); const w90=W(1990),w24=W(2024); const c24=D.filter(r=>r.is_aggregate=="false"&&r.year=="2024").sort((a,b)=>b.migrants-a.migrants); const o24=O.filter(r=>r.loc_type=="Country/Area"&&r.year=="2024").sort((a,b)=>b.migrants-a.migrants); const other=O.find(r=>r.location_code=="2003"&&r.year=="2024"); console.log({rows:{dest:D.length,orig:O.length},world1990:+w90.migrants,world2024:+w24.migrants,ratio:(w24.migrants/w90.migrants).toFixed(3),pct1990:w90.migrants_pct_population,pct2024:w24.migrants_pct_population,pop1990:+w90.population,pop2024:+w24.population,popGrowthPct:(100*(w24.population/w90.population-1)).toFixed(1),countries2024:c24.length,top5dest:c24.slice(0,5).map(r=>[r.location,+r.migrants,r.migrants_pct_population,r.estimate_basis]),usShareOfWorldPct:(100*c24[0].migrants/w24.migrants).toFixed(1),top3origin:o24.slice(0,3).map(r=>[r.location,+r.migrants]),other2024:+other.migrants,otherSharePct:(100*other.migrants/w24.migrants).toFixed(1),refugeesAddedCount:c24.filter(r=>r.refugees_added=="true").length,citizenBasisCount:c24.filter(r=>r.estimate_basis=="foreign citizens").length,foreignBornCount:c24.filter(r=>r.estimate_basis=="foreign-born").length,usVsNext3:[+c24[0].migrants,+c24[1].migrants+ +c24[2].migrants+ +c24[3].migrants]})'
```

Output:

```
{
  rows: { dest: 2280, orig: 2288 },
  world1990: 153916063,
  world2024: 304021813,
  ratio: '1.975',
  pct1990: '2.889',
  pct2024: '3.725',
  pop1990: 5327803110,
  pop2024: 8161972572,
  popGrowthPct: '53.2',
  countries2024: 233,
  top5dest: [
    [ 'United States of America', 52375047, '15.162', 'foreign-born' ],
    [ 'Germany', 16750084, '19.81', 'foreign-born' ],
    [ 'Saudi Arabia', 13683841, '40.291', 'foreign citizens' ],
    [ 'United Kingdom', 11845479, '17.133', 'foreign-born' ],
    [ 'France', 9186757, '13.805', 'foreign-born' ]
  ],
  usShareOfWorldPct: '17.2',
  top3origin: [ [ 'India', 18533845 ], [ 'China', 11701619 ], [ 'Mexico', 11596529 ] ],
  other2024: 22065614,
  otherSharePct: '7.3',
  refugeesAddedCount: 159,
  citizenBasisCount: 46,
  foreignBornCount: 180,
  usVsNext3: [ 52375047, 42279404 ]
}
```

Things to check:

- The world row against the UN workbook: `archive/undesa_pd_2024_ims_stock_by_sex_and_destination.xlsx`, Table 1, row "World" (1990: 153916063; 2024: 304021813) and Table 3 (2.888921752966205; 3.72485707735603).
- The UN's own report (`archive/undesa_pd_2025_intlmigstock_2024_key_facts_and_figures_advance-unedited.pdf`, paragraph 1): "304 million, a figure that has nearly doubled since 1990, when there were an estimated 154 million"; "3.7 per cent ... from 2.9 per cent in 1990". Annex II's World row: 153 916, 221 020, 304 022 thousand.
- "One in 27" is 100 / 3.725 = 26.8.
- Top destinations are ranked over country and area rows only (`is_aggregate` false).
- Licence: the CC BY 3.0 IGO line on every sheet of the three workbooks, and the general UN site terms (non-commercial, no redistribution "subject to more specific restrictions") in `archive/un-terms-of-use.html`. See archive/PROVENANCE.md for why the dataset's own notice is taken as governing.
- The build's own consistency checks (`node scripts/build.mjs`): male + female = total, Table 3 reproduced from Tables 1 and 2, destination and origin tables equal the World rows of the destination-origin table, countries sum to the world.
