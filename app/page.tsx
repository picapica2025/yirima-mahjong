import Home from "./home";

export default async function Page({searchParams}:{searchParams:Promise<{room?:string|string[]}>}) {
  const query=await searchParams;
  return <Home invited={!!query.room}/>;
}
