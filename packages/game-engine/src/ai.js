import {getPlayableCards} from "./engine.js";
export function chooseAIMove(state,index){
 const playable=getPlayableCards(state,index);
 if(!playable.length)return null;
 if(state.config.difficulty==="easy")return {indexes:[playable[Math.floor(Math.random()*playable.length)].cardIndex]};
 const powers=playable.filter(x=>["A","2","J","7","LION"].includes(x.card.rank));
 if(state.config.difficulty==="hard"&&powers.length)return {indexes:[powers[0].cardIndex],suit:"clubs"};
 return {indexes:[playable[0].cardIndex],suit:"clubs"};
}
