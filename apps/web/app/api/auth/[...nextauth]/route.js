import NextAuth from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
export const authOptions={secret:process.env.NEXTAUTH_SECRET||"development-only-secret-change-me",providers:[CredentialsProvider({name:"Email",credentials:{email:{label:"Email",type:"email"},password:{label:"Mot de passe",type:"password"}},authorize(){return null}})],session:{strategy:"jwt"}};
const handler=NextAuth(authOptions);export {handler as GET,handler as POST};
