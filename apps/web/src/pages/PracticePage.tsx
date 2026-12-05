import {
    X,
} from "lucide-react";
import { useState } from "react";


export function PracticePage() {
const [modal, setModal] = useState(true);
    return (
        <>
        <section className="relative p-8 m-3 bg-gradient-to-l from-blue-900 to-cyan-500 text-white/100 text-[13px] rounded-xl shadow-xl shadow-blue-150 border-3 border-green-500" >
            <X className="text-white hover:bg-white hover:text-black w-7 h-7 border rounded-lg absolute right-3 top-3"/>
            <p className="mt-4 text-justify tracking-[.1em]truncate leading-7">
            Lorem ipsum dolor sit amet consectetur adipisicing elit. Voluptatum, et, voluptates fuga praesentium sequi quae tempora cumque eos eum deleniti saepe sed dignissimos officia voluptatem ea odio suscipit incidunt accusantium fugit sapiente? Fuga quod, velit molestiae reprehenderit id sint sit dolorem deleniti, voluptas consectetur non officiis modi, repudiandae odit nulla.
            </p>
        </section>
        </>
    )
}