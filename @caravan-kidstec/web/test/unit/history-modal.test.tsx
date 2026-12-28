import { afterEach, expect, mock, test } from "bun:test"
import { cleanup, fireEvent, render } from "@testing-library/react"
import { StrictMode } from "react"

let pathname = "/history/movie/kanto/202410"
const replace = mock()
const back = mock()
mock.module("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace, back }),
}))

const { Modal } = await import("@/app/@modal/(.)history/modal")

afterEach(() => {
  cleanup()
  document.body.removeAttribute("style")
  replace.mockClear()
  back.mockClear()
})

test("swiping a movie does not navigate to a picture URL", () => {
  pathname = "/history/movie/kanto/202410"
  const { getByRole } = render(<Modal>movie</Modal>)
  const content = getByRole("img")
  fireEvent.mouseDown(content, { clientX: 200 })
  fireEvent.mouseMove(content, { clientX: 50 })
  fireEvent.mouseUp(content)
  expect(replace).not.toHaveBeenCalled()
})

test("unmounting restores the previous body styles", () => {
  document.body.style.height = "80vh"
  document.body.style.overflowY = "scroll"
  document.body.style.position = "relative"
  const { unmount } = render(<Modal>movie</Modal>)
  expect(document.body.style.overflowY).toBe("hidden")
  unmount()
  expect(document.body.style.height).toBe("80vh")
  expect(document.body.style.overflowY).toBe("scroll")
  expect(document.body.style.position).toBe("relative")
})

test("swiping a picture still navigates to the next picture", () => {
  pathname = "/history/image/kanto/202410/touch_cow_horn"
  const { getByRole } = render(<Modal>picture</Modal>)
  const content = getByRole("img")
  fireEvent.mouseDown(content, { clientX: 200 })
  fireEvent.mouseMove(content, { clientX: 50 })
  fireEvent.mouseUp(content)
  expect(replace).toHaveBeenCalledWith(
    "/history/image/kanto/202410/father_soldering",
  )
})

test("strict mode effect replay keeps scroll locked until unmount", () => {
  const { unmount } = render(
    <StrictMode>
      <Modal>movie</Modal>
    </StrictMode>,
  )
  expect(document.body.style.overflowY).toBe("hidden")
  unmount()
  expect(document.body.style.overflowY).toBe("")
})
