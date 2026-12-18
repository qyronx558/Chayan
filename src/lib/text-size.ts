/** Reading size, kept on this device and applied to the whole site. */
export const TEXT_SIZE_KEY = "settings:fontSize"

export const TEXT_SIZES = [
  { value: "sm", label: "Small", px: "14px" },
  { value: "base", label: "Default", px: "16px" },
  { value: "lg", label: "Large", px: "18px" },
  { value: "xl", label: "Extra large", px: "20px" },
] as const

export const textSizePx = (value: string) => TEXT_SIZES.find((s) => s.value === value && s.value !== "base")?.px ?? ""
