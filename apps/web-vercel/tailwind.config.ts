import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}","./components/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: {
      ink:"#171a21", coal:"#171a21", appbg:"#e8ebf0", accent:"#2f6bff",
      leaf:{50:"#eef6f0",100:"#dcefe0",500:"#1e7a46",600:"#17613a",700:"#124d2e"},
      marigold:{400:"#f2b33d",500:"#e69a12"},
    },
    fontFamily: { sans: ["system-ui","-apple-system","Segoe UI","Roboto","Noto Sans","sans-serif"] },
    boxShadow: { card:"0 10px 30px rgba(23,26,33,0.08)", soft:"0 4px 16px rgba(23,26,33,0.06)" },
  }},
  plugins: [],
};
export default config;
