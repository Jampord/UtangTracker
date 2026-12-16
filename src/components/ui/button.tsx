import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-control border border-transparent bg-clip-padding text-[15px] font-semibold whitespace-nowrap transition-colors outline-none select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
  {
    variants: {
      variant: {
        default:
          "rounded-primary bg-primary text-[17px] text-primary-foreground hover:bg-[color-mix(in_oklab,var(--primary),black_8%)] active:bg-[color-mix(in_oklab,var(--primary),black_14%)] [&_svg]:stroke-[2.25]",
        outline:
          "border-input bg-card text-foreground hover:bg-background active:bg-background",
        secondary:
          "border-input bg-card text-foreground hover:bg-background active:bg-background",
        ghost: "text-foreground hover:bg-background",
        destructive: "bg-transparent text-owe hover:bg-owe/10",
        link: "h-11 px-0 text-foreground underline decoration-border underline-offset-3 hover:decoration-current",
      },
      size: {
        default: "h-[52px] px-4",
        sm: "h-11 px-4",
        lg: "h-12 px-4",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
