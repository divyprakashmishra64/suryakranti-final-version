"use client";

import { useEffect, useState } from "react";
import { walletUpiGateway, type WalletState } from "@/lib/services/wallet-upi-gateway";

export function useWallet(riderId: string) {
  const [wallet, setWallet] = useState<WalletState>();
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void walletUpiGateway.load(riderId).then((value) => {
      if (active) setWallet(value);
    }, () => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [riderId, version]);

  function retry() {
    setFailed(false);
    setVersion((value) => value + 1);
  }

  return { wallet, setWallet, failed, retry };
}
