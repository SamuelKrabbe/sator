import { Box, type BoxProps } from '@chakra-ui/react'

/** Small badge do M3: só um ponto, sem texto. Quem o usa diz o que significa. */
export function UnseenDot(props: BoxProps) {
  return <Box data-unseen-dot aria-hidden="true" boxSize="1.5" borderRadius="full" bg="danger" flexShrink={0} {...props} />
}
