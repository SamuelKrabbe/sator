import { Box, type BoxProps } from '@chakra-ui/react'

// M3's small badge: a bare dot, no text. Its owner says what it means.
export function UnseenDot(props: BoxProps) {
  return <Box data-unseen-dot aria-hidden="true" boxSize="1.5" borderRadius="full" bg="danger" flexShrink={0} {...props} />
}
