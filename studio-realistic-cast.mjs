// Pinned Rocketbox assets. Each carries its own native body animation.
export const realisticCast=[
 ['daniel_formal','8ef0dab613030fef266fc6a19521298e6f4f246e','m','formal'],
 ['sophia_formal','6301b282f68fd1f95f2e461313666647db3cd56a','f','formal'],
 ['ethan_casual','c91c29eb512d6b459547432de81937d42ef1132c','m','casual'],
 ['emma_casual','17f922a84643c38dee8771f9613d6c883672f539','f','casual'],
 ['arjun_smart','ff072e481798bc84a8e4b5f95cac23c9e86e3f68','m','smart'],
 ['mia_smart','3fb31dc5e5bb4535fb75ee5d888a60c524811685','f','smart']
];
export function pickRealistic(variant,location,pose){
 const female=[9,13,19,24,27,29].includes(variant),gender=female?'f':'m',n=Math.abs(Math.floor(Number(variant)||0));
 // Identity is stable across shots. Wardrobe can change independently.
 const options=realisticCast.filter(x=>x[2]===gender);
 return options[n%options.length][0];
}
export function realisticWardrobe(location){
 if(['archive','office','school','laboratory','server-room'].includes(location))return 'formal';
 return 'original';
}

// Multiply only the imported clothing's albedo, not skin or hair.
// Values are linear-light multipliers; no texture downloads or extra rig assets.
const palettes={
 original:[[1,1,1],[.82,.94,1],[.97,.84,.69],[.74,.91,.77],[.65,.74,.84],[.91,.71,.67],[.86,.82,.96],[.69,.67,.61],[.57,.75,.72]],
 formal:[[1,1,1],[.72,.82,.96],[.88,.78,.63],[.68,.79,.72],[.59,.65,.76],[.83,.69,.67],[.77,.75,.88],[.65,.62,.58],[.53,.69,.69]],
 work:[[.91,.88,.81],[.75,.85,.95],[.98,.83,.65],[.72,.86,.70],[.57,.67,.81],[.83,.70,.64],[.78,.77,.84],[.64,.63,.57],[.58,.73,.68]],
 outdoor:[[.94,.91,.83],[.79,.89,.98],[.95,.84,.66],[.71,.88,.68],[.62,.71,.82],[.90,.72,.65],[.81,.79,.91],[.73,.66,.58],[.60,.77,.71]]
};
export function realisticAppearance(variant,location){
 const n=((Math.floor(Number(variant)||0)%32)+32)%32,id=pickRealistic(n,location,'idle'),female=realisticCast.find(x=>x[0]===id)[2]==='f';
 const peers=Array.from({length:32},(_,i)=>i).filter(i=>pickRealistic(i,location,'idle')===id),rank=peers.indexOf(n);
 const family=['archive','office','school','laboratory','server-room','library'].includes(location)?'formal':['factory','garage','warehouse','workshop'].includes(location)?'work':['forest','mountain','park','beach','bridge','river','station'].includes(location)?'outdoor':'original';
 const palette=rank%palettes[family].length,cycle=Math.floor(rank/palettes[family].length);
 // Keep the previous measured rig heights for the six proof characters.
 const height=[0,1,2,9,13,29].includes(n)?1.73+(n%5-2)*.035:(female?1.60:1.66)+((n*7)%13)*.015;
 return {id,variant:n,wardrobe:family==='formal'?'formal':'original',family,palette,cycle,height,clothingTint:palettes[family][palette].map(x=>x*(cycle?.91:1))};
}
export function isClothingMesh(name){
 return /^(Outfit_(original|formal)|Top_(shirt|tee)|Trousers)$/i.test(String(name||'').replace(/\.\d+$/,''));
}
