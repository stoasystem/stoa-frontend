import { Component } from 'react'

/**
 * Says so just before a render's changes reach the page: the one moment what
 * is on screen can still be measured or copied. Put next to what it is about.
 */
export class BeforeChange extends Component<{ take: () => void }> {
  getSnapshotBeforeUpdate() {
    this.props.take()
    return null
  }
  componentDidUpdate() {}
  render() {
    return null
  }
}
