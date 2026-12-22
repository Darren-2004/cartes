import {getServerSession} from "next-auth";import {authOptions} from "../../auth/[...nextauth]/route";
import { ACHIEVEMENT_DEFINITIONS } from "../../../../../../apps/game-server/src/achievements";
export async function GET(){const s=await getServerSession(authOptions);if(!s)return Response.json({error:"Unauthorized"},{status:401});return Response.json({unlocked:[],locked:ACHIEVEMENT_DEFINITIONS.map(d=>({code:d.code,label:d.label,description:d.description}))});}
