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
