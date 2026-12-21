"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { buttonVariants } from "@/components/ui/button-variants"
import { useIsOffline } from "@/lib/offline/offline-context"

function Button({
  className,
  variant = "default",
  size = "default",
  offlineOk = false,
  disabled,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants> & { offlineOk?: boolean }) {
  const offline = useIsOffline()
  return (
    <ButtonPrimitive
      data-slot="button"
      disabled={disabled || (offline && !offlineOk)}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button }
