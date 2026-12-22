"use client";
import {useEffect,useState} from "react";import QRCode from "qrcode";
export default function QRCodeBox({value}){const [src,setSrc]=useState("");useEffect(()=>{QRCode.toDataURL(value).then(setSrc)},[value]);return <div><img src={src} width={140} height={140} alt="QR code"/><div>Scannez pour rejoindre</div></div>}
